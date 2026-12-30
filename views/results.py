import streamlit as st

import ui
from sst.report import score_sheet

store = ui.get_store()

st.title("Results")
results = store.results()
if not results:
    st.info("No rounds yet. Play one on the Play page.")
    st.stop()

# Built from the results, so deleted players can still be looked up.
names = {r.player_id: r.player_name for r in reversed(results)}
who = st.selectbox("Player", [None, *names],
                   format_func=lambda i: "Everyone" if i is None else f"{names[i]} (ID {i})")
if who is not None:
    results = [r for r in results if r.player_id == who]
    st.line_chart({"Score": [r.score for r in reversed(results)]}, x_label="Round", y_label="Score")

st.dataframe(
    [{"Round": r.id, "Date (UTC)": r.played_at.strftime("%Y-%m-%d %H:%M"),
      "Player": r.player_name, "Level": r.level_name, "Balls": r.balls, "Green": r.greens,
      "Purple": r.purples, "Missed": r.reds, "Offside": r.offsides, "Score": r.score}
     for r in results],
    hide_index=True,
)
picked = st.selectbox("Score sheet", results,
                      format_func=lambda r: f"Round {r.id}: {r.player_name}, {r.score} points")
sheet = score_sheet(picked)
st.code(sheet, language=None)
st.download_button("Download score sheet", sheet, file_name=f"score-sheet-{picked.id}.txt")
