"""Super Soccer Tech dashboard: streamlit run streamlit_app.py"""

from pathlib import Path

import streamlit as st

import ui

ASSETS = Path(__file__).parent / "assets"
st.set_page_config(page_title="Super Soccer Tech", page_icon=str(ASSETS / "icon.png"),
                   layout="wide")
st.logo(str(ASSETS / "logo.png"), size="large")

PAGES = [
    st.Page("views/home.py", title="Main menu", icon="🏠", default=True),
    st.Page("views/play.py", title="Play", icon="⚽"),
    st.Page("views/players.py", title="Players", icon="👤"),
    st.Page("views/levels.py", title="Levels", icon="🎯"),
    st.Page("views/results.py", title="Results", icon="🏆"),
]
page = st.navigation(PAGES)
if not ui.database_url():
    st.sidebar.warning("No database set: players, levels and results are lost when the app restarts.")
ui.get_store()
ui.apply_style()
if page != PAGES[0]:  # the main menu already shows every page
    ui.menu_button(PAGES, page)
ui.show_flash()
page.run()
