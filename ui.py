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


NEW = "_new"  # what an editor holds while adding something


def open_editor(kind: str, item) -> None:
    st.session_state[f"{kind}_open"] = item


def saved_editor(kind: str, item) -> None:
    """Keep the saved item open. The list can only follow on the next run."""
    open_editor(kind, item)
    st.session_state[f"_{kind}_saved"] = item


def close_editor(kind: str) -> None:
    st.session_state.pop(f"{kind}_open", None)


def editor_bar(kind: str, label: str, choices: list, show=str):
    """A list with Load and New buttons. Returns what is open: nothing until
    one of them is pressed, then an item from the list or NEW."""
    pick = f"{kind}_pick"
    if f"_{kind}_saved" in st.session_state:  # show what was just saved in the list
        st.session_state[pick] = st.session_state.pop(f"_{kind}_saved")
    if st.session_state.get(pick) not in (None, *choices):
        del st.session_state[pick]
    st.selectbox(label, choices, key=pick, format_func=show,
                 placeholder=f"No {label.lower()} found")

    def load():
        if st.session_state.get(pick) is not None:
            open_editor(kind, st.session_state[pick])

    opened = st.session_state.get(f"{kind}_open")
    with st.container(horizontal=True):
        st.button("Load", type="primary", key=f"{kind}_load", on_click=load,
                  disabled=not choices)
        st.button("New", key=f"{kind}_new", on_click=open_editor, args=(kind, NEW))
        if opened is not None:
            st.button("Close", key=f"{kind}_close", on_click=close_editor, args=(kind,))
    if opened is not None:
        st.caption(f"New {label.lower()}" if opened == NEW else f"Editing {show(opened)}"
                   if opened in choices else f"Editing {label.lower()}")
    return opened


MENU_CSS = """<style>
[class*="st-key-menu_"] { position: fixed; z-index: 999991; width: auto !important;
  left: 1rem; bottom: calc(1rem + env(safe-area-inset-bottom)); }
[class*="st-key-menu_"] button { min-height: 3.5rem; min-width: 9rem; font-size: 1.15rem;
  border-radius: 2rem; background: #c8481f !important; color: #fff !important; border: none;
  box-shadow: 0 2px 10px rgba(0,0,0,.35); }
[class*="st-key-menu_"] button p { font-size: 1.15rem; font-weight: 600; }
.stMainBlockContainer { padding-bottom: 7rem; }
[data-testid="stPopoverBody"]:has(.st-key-nav_items) {
  width: calc(100vw - 2rem) !important; max-width: calc(100vw - 2rem) !important; }

/* Full-width, large entries: main menu, bottom menu and side menu. */
.st-key-home a, .st-key-nav_items a, [data-testid="stSidebarNavLink"] {
  width: 100% !important; margin: 0 0 .6rem !important; min-height: 4rem;
  padding: .6rem 1.2rem !important; gap: .8rem; align-items: center;
  border: 1px solid rgba(128,128,128,.35); border-radius: .9rem; }
.st-key-home a p, .st-key-home a span, .st-key-nav_items a p, .st-key-nav_items a span,
[data-testid="stSidebarNavLink"] span, [data-testid="stSidebarNavLink"] p {
  font-size: 1.6rem !important; line-height: 2rem !important; font-weight: 600; }
.st-key-home a { min-height: 5rem; justify-content: center; }
.st-key-home { max-width: 40rem; margin: 0 auto; }
[data-testid="stSidebarNavItems"] { padding-left: .8rem; padding-right: .8rem;
  max-height: none !important; }
[data-testid="stSidebarNavItems"] li, [data-testid="stSidebarNavItems"] li > div {
  width: 100%; }
.stMain:has(.st-key-home) [data-testid="stImage"] img { max-height: 30vh; object-fit: contain; }
</style>"""


def menu_styles() -> None:
    st.html(MENU_CSS)


def menu_button(pages, current) -> None:
    """A large button at the bottom: the sidebar arrows are small on a phone."""
    # A new key on each page, so the menu comes up closed after picking one.
    with st.container(key=f"menu_{current.url_path or 'play'}"):
        with st.popover("☰ Menu"), st.container(key="nav_items"):
            for page in pages:
                st.page_link(page, width="stretch")


def flash(message: str, kind: str = "success") -> None:
    st.session_state["_flash"] = (kind, message)


def show_flash() -> None:
    if "_flash" in st.session_state:
        kind, message = st.session_state.pop("_flash")
        getattr(st, kind)(message)
