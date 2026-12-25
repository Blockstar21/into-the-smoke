# Into the Smoke

A realistic first-person firefighting game that runs in the browser: phone (landscape or portrait), Bluetooth controller, keyboard and mouse, and Quest VR (WebXR).

Missions in this build:
1. Fire Academy: Turnout (gear up and go on air)
2. Fire Academy: Hose Line (stretch a line, knock down three training fires)
3. Fire Academy: Entry & Search (forcible entry, search in smoke, drag out the dummy)
4. Engine 3: First Call, Car Fire
5. Engine 3: Working Fire, Linden Court (child trapped, flashover and backdraft signs)

Plain ES modules, no build step. three.js loads from jsdelivr. Saves are versioned in localStorage (`into-the-smoke:save`); on the GitHub site the shared game-accounts kit in `game-accounts/` adds sign-in once it is present and configured.

## Credits

The people are built on the MakeHuman base body (CC0 1.0 Universal, public domain). See `people/LICENSE.txt` for the source and terms.
