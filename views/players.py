from datetime import date

import streamlit as st

import ui
from sst.models import Player

store = ui.get_store()


@st.dialog("Delete player?")
def confirm_delete(player):
    st.write(f"**{player.name}** will be removed. Saved results stay.")
    a, b = st.columns(2)
    if a.button("Yes, delete", type="primary"):
        store.delete_player(player.id)
        ui.flash(f"Deleted {player.name}.")
        st.rerun()
    if b.button("Keep"):
        st.rerun()


st.title("Players")
search = st.text_input("Search by ID, name or mobile")
found = store.players(search)
everyone = store.players() if search else found
NEW = "➕ New player"
by_id = {p.id: p for p in found}
if "_saved_player" in st.session_state:  # show what was just saved
    st.session_state["player_pick"] = st.session_state.pop("_saved_player")
if st.session_state.get("player_pick") not in (None, NEW, *by_id):
    del st.session_state["player_pick"]
choice = st.selectbox("Player", [NEW, *by_id], key="player_pick",
                      format_func=lambda i: i if i == NEW else f"{by_id[i].name} (ID {i})")
player = by_id.get(choice)
tag = player.id if player else "new"

if player and player.photo:
    st.image(player.photo, width=160)
with st.form(f"player_{tag}"):
    number = st.number_input("ID", min_value=0, step=1, disabled=player is not None,
                             value=player.id if player else max((p.id for p in everyone), default=0) + 1)
    name = st.text_input("Name", player.name if player else "")
    mobile = st.text_input("Mobile", player.mobile if player else "")
    born = st.date_input("Date of birth", player.birth_date if player else None,
                         min_value=date(1900, 1, 1), max_value=date.today())
    photo = st.file_uploader("Photo", type=["jpg", "jpeg", "png"])
    saved = st.form_submit_button("Save", type="primary")

if saved:
    if not name.strip():
        st.error("A player needs a name.")
    elif player is None and any(p.id == number for p in everyone):
        st.error(f"ID {number} is already used.")
    elif photo and photo.size > 2_000_000:
        st.error("The photo must be under 2 MB.")
    else:
        store.save_player(Player(int(number), name.strip(), mobile.strip(), born,
                                 photo.getvalue() if photo else (player.photo if player else None)))
        ui.flash(f"Saved {name.strip()}.")
        st.session_state["_saved_player"] = int(number)
        st.rerun()

if player and st.button("Delete player"):
    confirm_delete(player)
