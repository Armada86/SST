"""Shared by the pages: the store and flash messages."""

import os

import streamlit as st

from sst.memory import MemoryStore
from sst.models import Level, Player, Rotation
from sst.storage import Store

STARTER_LEVELS = (
    Level("1 - Warm up", balls=5, green_seconds=6, purple_seconds=4, high_speed=1, low_speed=1),
    Level("2 - Match pace", balls=10, green_seconds=4, purple_seconds=3),
    Level("3 - Moving target", balls=10, green_seconds=4, purple_seconds=3, high_speed=3,
          low_speed=3, rotation=Rotation.COUNTER_CLOCKWISE, move_speed=2),
)


def database_url() -> str | None:
    try:
        url = st.secrets.get("DATABASE_URL")
    except FileNotFoundError:  # no secrets file at all
        url = None
    return url or os.environ.get("DATABASE_URL")


@st.cache_resource(show_spinner="Opening the database...")
def get_store():
    url = database_url()
    store = Store(url) if url else MemoryStore()
    store.create_tables()
    if not store.players():
        store.save_player(Player(0, "Default Player"))
    if not store.levels():
        for level in STARTER_LEVELS:
            store.save_level(level)
    return store


def flash(message: str, kind: str = "success") -> None:
    st.session_state["_flash"] = (kind, message)


def show_flash() -> None:
    if "_flash" in st.session_state:
        kind, message = st.session_state.pop("_flash")
        getattr(st, kind)(message)
