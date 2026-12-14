# Game design

## Matching

Select two identical tiles to remove them. The path runs horizontally and vertically through empty cells and can bend at most twice. A clear lane around the board lets players connect tiles along the outside edge.

A match leaves two empty cells. Other tiles stay where they are. Hint highlights a legal pair. Shuffle redistributes the remaining tiles. When no legal pair remains, the game shuffles automatically.

## Board layout

A new portrait round starts with six columns and twelve rows. In landscape, the engine measures the board area, reserves space for the outside lane and selects a cell size between 48 and 96 CSS pixels. It reduces the column count by one if the grid would contain an odd number of tiles.

The grid dimensions belong to the round. Rotation and resizing can transpose the display while preserving tile positions, selection and progress. Retrying a timed level keeps its dimensions. Starting the next level measures the available space again.

## Scoring and progression

Casual uses 12 tile types and has no time limit. Timed starts at three minutes. As levels advance, the engine increases the variety of tiles and the difficulty of the opening board. The time limit gradually approaches two and a half minutes.

Each match adds 100 points. Clearing a timed board adds five points per full second remaining. The total carries into the next level. Retry restores the score from the start of the level. Hints and shuffles leave the score unchanged.

## Saving and controls

The app stores one game, the sound setting and separate best scores for each mode in local storage under `veggie-link.v1`. Board cells contain numeric indices into the asset list or null for an empty cell. English tile names provide accessible labels. The order of the asset list determines how saved boards appear.

Leaving the game pauses play. Continue restores the saved board. Starting another game asks for confirmation before replacing progress and retains both best scores.

## Visual design

The interface uses English labels, US number formatting and the system sans-serif font. Wide windows place the menu beside the illustration and the timer alongside the score. Compact screens stack the menu and place the timer below the title.

The two atlases in `docs/art/` contain the 24 tile characters. The home illustration comes from `friends.png`. The app loads the transparent PNGs from `public/assets/` and draws connection paths in SVG.
