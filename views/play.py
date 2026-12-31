import base64
import uuid
from pathlib import Path

import streamlit as st

import ui
from sst.game import result_from_report, round_config
from sst.planner import plan_round

WEB = Path(__file__).resolve().parent.parent / "sst" / "web"


def game_component():
    # Not cached: a cached copy would keep serving old game files after an update.
    read = lambda name: (WEB / name).read_text(encoding="utf-8")
    badge = base64.b64encode((WEB / "badge.png").read_bytes()).decode()
    return st.components.v2.component(
        "sst_game", html=read("game.html"), css=read("game.css"),
        js=f'const BADGE = "data:image/png;base64,{badge}";\n'
           + read("three.bundle.js") + read("engine.js") + read("conveyor.js") + read("view3d.js")
           + read("parts.js") + read("legs.js") + read("intro.js")
           + read("viewgl.js") + read("game.js"),
    )


def load_round(player, level):
    shots = plan_round(level)
    st.session_state["round"] = {
        "id": uuid.uuid4().hex, "player": player, "level": level, "balls": len(shots),
        "config": round_config(level, shots, flashing=True),
    }


def save_round():
    current = st.session_state.get("round")
    report = st.session_state["game"].finished
    if not current or not report or report["roundId"] != current["id"] or "result" in current:
        return
    result = result_from_report(current["player"], current["level"], current["balls"], report)
    ui.get_store().save_result(result)
    current["result"] = result  # saved once


store = ui.get_store()
players, levels = store.players(), store.levels()

st.title("Play")
if not players or not levels:
    st.info("Add at least one player and one level first.")
    st.stop()

with st.expander("Round setup", expanded=True):
    a, b = st.columns(2)
    player = a.selectbox("Player", players, format_func=lambda p: f"{p.name} (ID {p.id})")
    level = b.selectbox("Level", levels, format_func=lambda lv: lv.name)
    with st.container(key="load", horizontal=True, horizontal_alignment="center"):
        st.button("Load round", type="primary", on_click=load_round, args=(player, level))

# The game shows nothing on the page itself: loading a round opens it full screen.
current = st.session_state.get("round")
if current:
    game_component()(key="game", data={"roundId": current["id"], "config": current["config"]},
                     on_finished_change=save_round)
