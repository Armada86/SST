"""The main menu: what the app opens on."""

from pathlib import Path

import streamlit as st

st.image(str(Path(__file__).resolve().parent.parent / "assets" / "logo_hd.png"),
         width="stretch")
with st.container(key="home"):
    st.page_link("views/play.py", label="Play", icon="⚽", width="stretch")
    st.page_link("views/players.py", label="Players", icon="👤", width="stretch")
    st.page_link("views/levels.py", label="Levels", icon="🎯", width="stretch")
    st.page_link("views/results.py", label="Results", icon="🏆", width="stretch")
