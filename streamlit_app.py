"""Super Soccer Tech dashboard: streamlit run streamlit_app.py"""

import streamlit as st

import ui

st.set_page_config(page_title="Super Soccer Tech", page_icon="⚽", layout="wide")

page = st.navigation([
    st.Page("views/play.py", title="Play", icon="⚽", default=True),
    st.Page("views/players.py", title="Players", icon="👤"),
    st.Page("views/levels.py", title="Levels", icon="🎯"),
    st.Page("views/results.py", title="Results", icon="🏆"),
])
if not ui.database_url():
    st.sidebar.warning("No database set: players, levels and results are lost when the app restarts.")
ui.get_store()
ui.show_flash()
page.run()
