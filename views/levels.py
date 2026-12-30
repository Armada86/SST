import streamlit as st

import ui
from sst.models import SHOOTERS, WINDOWS, Level, Rotation, Selector

store = ui.get_store()
SELECTORS = {Selector.HIGH: "High", Selector.LOW: "Low", Selector.MIX: "Mix",
             Selector.SPECIFIC: "Specific"}
ROTATIONS = {Rotation.NONE: "Still", Rotation.CLOCKWISE: "Clockwise",
             Rotation.COUNTER_CLOCKWISE: "Counter-clockwise"}
SPEEDS = {1: "0.5 s", 4: "0.75 s", 2: "1 s", 3: "2 s"}


@st.dialog("Delete level?")
def confirm_delete(name):
    st.write(f"**{name}** will be removed. Saved results stay.")
    a, b = st.columns(2)
    if a.button("Yes, delete", type="primary"):
        store.delete_level(name)
        ui.flash(f"Deleted {name}.")
        st.rerun()
    if b.button("Keep"):
        st.rerun()


st.title("Levels")
levels = store.levels()
NEW = "➕ New level"
by_name = {x.name: x for x in levels}
if "_saved_level" in st.session_state:  # show what was just saved
    st.session_state["level_pick"] = st.session_state.pop("_saved_level")
if st.session_state.get("level_pick") not in (None, NEW, *by_name):
    del st.session_state["level_pick"]
old = by_name.get(st.selectbox("Level", [NEW, *by_name], key="level_pick"))
base = old or Level("New level")

with st.form(f"level_{old.name if old else 'new'}"):
    name = st.text_input("Level name", old.name if old else "", disabled=old is not None)
    a, b, c = st.columns(3)
    balls = a.number_input("Number of balls", 1, 200, base.balls)
    green = b.number_input("Green time (seconds)", 0, 60, base.green_seconds)
    purple = c.number_input("Purple time (seconds)", 0, 60, base.purple_seconds)

    a, b = st.columns(2)
    shooter_sel = a.radio("Shooters", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                          index=list(SELECTORS).index(base.shooter_selector))
    shooters = a.multiselect("Specific shooters", SHOOTERS, base.shooters,
                             help="Used with Specific. Odd are low, even are high.")
    window_sel = b.radio("Windows", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                         index=list(SELECTORS).index(base.window_selector))
    windows = b.multiselect("Specific windows", WINDOWS, base.windows,
                            help="Used with Specific. Odd are low, even are high.")

    a, b = st.columns(2)
    high_speed = a.slider("High shooters: speed", 1, 4, base.high_speed)
    high_angle = a.slider("High shooters: angle", 0, 7, base.high_angle)
    low_speed = b.slider("Low shooters: speed", 1, 4, base.low_speed)
    low_angle = b.slider("Low shooters: angle", 0, 7, base.low_angle)

    a, b = st.columns(2)
    rotation = a.radio("Moving windows", list(ROTATIONS), format_func=ROTATIONS.get,
                       index=list(ROTATIONS).index(base.rotation))
    move = b.radio("Time on each window when moving", list(SPEEDS), format_func=SPEEDS.get,
                   index=list(SPEEDS).index(base.move_speed))
    saved = st.form_submit_button("Save", type="primary")

if saved:
    name = name.strip()
    if old is None and any(x.name == name for x in levels):
        st.error(f"There is already a level called {name}.")
    else:
        try:
            level = Level(name=name, balls=balls, green_seconds=green, purple_seconds=purple,
                          seconds_between_balls=base.seconds_between_balls,
                          shooter_selector=shooter_sel, window_selector=window_sel,
                          shooters=tuple(shooters), windows=tuple(windows),
                          high_speed=high_speed, high_angle=high_angle,
                          low_speed=low_speed, low_angle=low_angle,
                          rotation=rotation, move_speed=move)
        except ValueError as error:
            st.error(str(error))
        else:
            store.save_level(level)
            ui.flash(f"Saved {name}.")
            st.session_state["_saved_level"] = name
            st.rerun()

if old and st.button("Delete level"):
    confirm_delete(old.name)
