import base64
import uuid
from pathlib import Path

import streamlit as st

import ui
from sst.game import result_from_report, round_config
from sst.planner import plan_round, test_round
from sst.report import score_sheet

WEB = Path(__file__).resolve().parent.parent / "sst" / "web"


def game_component():
    # Not cached: a cached copy would keep serving old game files after an update.
    read = lambda name: (WEB / name).read_text(encoding="utf-8")
    badge = base64.b64encode((WEB / "badge.png").read_bytes()).decode()
    return st.components.v2.component(
        "sst_game", html=read("game.html"), css=read("game.css"),
        js=f'const BADGE = "data:image/png;base64,{badge}";\n'
           + read("engine.js") + read("view3d.js") + read("game.js"),
    )


def load_round(player, level, shooters, flashing, test):
    shots = test_round() if test else plan_round(level)
    st.session_state["round"] = {
        "id": uuid.uuid4().hex, "player": player, "level": level, "balls": len(shots),
        "config": round_config(level, shots, fire_shooters=shooters and not test,
                               flashing=flashing),
    }


def save_round():
    current = st.session_state.get("round")
    report = st.session_state["game"].finished
    if not current or not report or report["roundId"] != current["id"] or "result" in current:
        return
    result = result_from_report(current["player"], current["level"], current["balls"], report)
    ui.get_store().save_result(result)
    current["result"] = result


store = ui.get_store()
players, levels = store.players(), store.levels()

st.title("Play")
if not players or not levels:
    st.info("Add at least one player and one level first.")
    st.stop()

current = st.session_state.get("round")
with st.expander("Round setup", expanded=current is None):
    a, b = st.columns(2)
    player = a.selectbox("Player", players, format_func=lambda p: f"{p.name} (ID {p.id})")
    level = b.selectbox("Level", levels, format_func=lambda lv: lv.name)
    c, d, e = st.columns(3)
    shooters = c.checkbox("Shooters pass the ball", value=True)
    flashing = d.checkbox("Start-up light show")
    test = e.checkbox("Test level (all 48 windows)")
    st.button("Load round", type="primary", on_click=load_round,
              args=(player, level, shooters, flashing, test))

if current:
    st.caption(f"{current['player'].name} · {current['level'].name}")
    game_component()(key="game", data={"roundId": current["id"], "config": current["config"]},
                     on_finished_change=save_round)
    if "result" in current:
        st.success("Round saved. Open Round setup and press Load round to play again.")
        st.code(score_sheet(current["result"]), language=None)
else:
    st.info("Choose a player and a level, then press **Load round**.")
