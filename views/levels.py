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
        ui.close_editor("level")
        ui.flash(f"Deleted {name}.")
        st.rerun()
    if b.button("Keep"):
        st.rerun()


st.title("Levels")
levels = store.levels()
by_name = {x.name: x for x in levels}
opened = ui.editor_bar("level", "Level", list(by_name))
if opened is None:
    st.stop()
old = by_name.get(opened)
base = old or Level("New level")
# The levels the app comes with can be looked at and played, not changed.
locked = old is not None and old.name in {x.name for x in ui.STARTER_LEVELS}
if locked:
    st.info("This built-in level can't be changed or deleted. Press New to make your own.")

def card(key, title):
    box = st.container(border=True, key=f"card_{key}")
    box.subheader(title)
    return box


def numbers(where, key, label, options, value):
    """Small numbers as a row of large buttons, easier to tap than a slider."""
    with where.container(key=f"numbers_{key}"):
        return st.radio(label, options, index=options.index(value), horizontal=True,
                        disabled=locked)


with st.form(f"level_{old.name if old else 'new'}", border=False):
    with card("round", "Round"):
        name = st.text_input("Level name", old.name if old else "", disabled=old is not None)
        a, b, c = st.columns(3)
        balls = a.number_input("Number of balls", 1, 200, base.balls, disabled=locked)
        green = b.number_input("Green time (seconds)", 0, 60, base.green_seconds, disabled=locked)
        purple = c.number_input("Purple time (seconds)", 0, 60, base.purple_seconds, disabled=locked)

    with card("shooters", "Shooters"):
        shooter_sel = st.radio("Which shooters", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                               index=list(SELECTORS).index(base.shooter_selector), disabled=locked)
        shooters = st.multiselect("Specific shooters", SHOOTERS, base.shooters,
                                  help="Used with Specific. Odd are low, even are high.", disabled=locked)

    with card("windows", "Windows"):
        window_sel = st.radio("Which windows", list(SELECTORS), horizontal=True, format_func=SELECTORS.get,
                              index=list(SELECTORS).index(base.window_selector), disabled=locked)
        windows = st.multiselect("Specific windows", WINDOWS, base.windows,
                                 help="Used with Specific. Odd are low, even are high.", disabled=locked)

    with card("passes", "Passes"):
        st.caption("Speed: 1 is slow, 4 is fast. Angle: 0 to 7.")
        a, b = st.columns(2)
        high_speed = numbers(a, "high_speed", "High shooters: speed", list(range(1, 5)), base.high_speed)
        high_angle = numbers(a, "high_angle", "High shooters: angle", list(range(8)), base.high_angle)
        low_speed = numbers(b, "low_speed", "Low shooters: speed", list(range(1, 5)), base.low_speed)
        low_angle = numbers(b, "low_angle", "Low shooters: angle", list(range(8)), base.low_angle)

    with card("moving", "Moving windows"):
        rotation = st.radio("Direction", list(ROTATIONS), format_func=ROTATIONS.get, horizontal=True,
                            index=list(ROTATIONS).index(base.rotation), disabled=locked)
        move = st.radio("Time on each window when moving", list(SPEEDS), format_func=SPEEDS.get,
                        horizontal=True, index=list(SPEEDS).index(base.move_speed), disabled=locked)
    saved = st.form_submit_button("Save", type="primary", disabled=locked, width="stretch")

if saved and not locked:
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
            ui.saved_editor("level", name)
            st.rerun()

if old and not locked and st.button("Delete level"):
    confirm_delete(old.name)
