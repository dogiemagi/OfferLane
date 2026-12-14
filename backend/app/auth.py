"""Email + password accounts with server-side sessions in an HttpOnly cookie."""
import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from .db import now, tx
from .ratelimit import by_ip

router = APIRouter(prefix="/api")

COOKIE = "prep_session"
SESSION_DAYS = 30
SECURE_COOKIE = os.getenv("COOKIE_SECURE", "false").lower() == "true"  # set true behind HTTPS
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---- passwords (scrypt, stdlib) ----

def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${dk.hex()}"


def verify_password(pw: str, stored: str) -> bool:
    try:
        _, salt, dk = stored.split("$")
        test = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1, dklen=32)
        return hmac.compare_digest(test.hex(), dk)
    except ValueError:
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()  # only the hash is stored


# ---- models ----

class User(BaseModel):
    id: int
    email: str
    name: str
    created_at: str


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=200)


class LoginIn(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class PasswordIn(BaseModel):
    current: str = Field(max_length=200)
    new: str = Field(min_length=8, max_length=200)


# ---- session helpers ----

def _start_session(resp: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    with tx() as con:
        con.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
        con.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_token_hash(token), user_id, expires.isoformat(timespec="seconds")))
    resp.set_cookie(COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax", secure=SECURE_COOKIE, path="/")


def current_user(prep_session: str | None = Cookie(default=None)) -> User:
    if not prep_session:
        raise HTTPException(401, "Please log in.")
    with tx() as con:
        row = con.execute(
            "SELECT u.id, u.email, u.name, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id "
            "WHERE s.token_hash = ? AND s.expires_at > ?", (_token_hash(prep_session), now())).fetchone()
    if not row:
        raise HTTPException(401, "Your session has expired. Please log in again.")
    return User(**dict(row))


# ---- routes ----

@router.post("/auth/register", response_model=User, dependencies=[by_ip("register", 5, 3600)])
def register(body: RegisterIn, resp: Response):
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "Enter a valid email address.")
    with tx() as con:
        if con.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(409, "An account with this email already exists. Log in instead.")
        cur = con.execute("INSERT INTO users(email, name, pw_hash, created_at) VALUES (?, ?, ?, ?)",
                          (email, body.name.strip(), hash_password(body.password), now()))
        uid = cur.lastrowid
    _start_session(resp, uid)
    return current_user_by_id(uid)


@router.post("/auth/login", response_model=User, dependencies=[by_ip("login", 10, 600)])
def login(body: LoginIn, resp: Response):
    with tx() as con:
        row = con.execute("SELECT id, pw_hash FROM users WHERE email = ?", (body.email.strip().lower(),)).fetchone()
    if not row or not verify_password(body.password, row["pw_hash"]):
        raise HTTPException(401, "Email or password is incorrect.")
    _start_session(resp, row["id"])
    return current_user_by_id(row["id"])


@router.post("/auth/logout")
def logout(resp: Response, prep_session: str | None = Cookie(default=None)):
    if prep_session:
        with tx() as con:
            con.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(prep_session),))
    resp.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/me", response_model=User)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=User)
def update_me(body: ProfileIn, user: User = Depends(current_user)):
    with tx() as con:
        con.execute("UPDATE users SET name = ? WHERE id = ?", (body.name.strip(), user.id))
    return current_user_by_id(user.id)


@router.post("/me/password")
def change_password(body: PasswordIn, user: User = Depends(current_user)):
    with tx() as con:
        row = con.execute("SELECT pw_hash FROM users WHERE id = ?", (user.id,)).fetchone()
        if not verify_password(body.current, row["pw_hash"]):
            raise HTTPException(400, "Current password is incorrect.")
        con.execute("UPDATE users SET pw_hash = ? WHERE id = ?", (hash_password(body.new), user.id))
    return {"ok": True}


@router.delete("/me")
def delete_me(resp: Response, user: User = Depends(current_user)):
    with tx() as con:
        con.execute("DELETE FROM users WHERE id = ?", (user.id,))  # cascades to plans, mocks, sessions
    resp.delete_cookie(COOKIE, path="/")
    return {"ok": True}


def current_user_by_id(uid: int) -> User:
    with tx() as con:
        row = con.execute("SELECT id, email, name, created_at FROM users WHERE id = ?", (uid,)).fetchone()
    return User(**dict(row))
