// POP UI's draft entry: components that work and are tested but are not yet at the definition of done (CONTRIBUTING.md).
// No promise is made about them: any release may change them. Pin an exact version if you use them. Each moves to the
// react entry, unchanged in behaviour, in the release that brings what it still lacks.
export { Value } from '../react/value.ts';
export type { Controlled, Keyed, ValueProps, ValueState } from '../react/value.ts';
export { DialField } from '../react/dial-field.ts';
export type { DialFieldProps } from '../react/dial-field.ts';
export { ValueRow } from '../react/value-row.ts';
export type { CustomRowProps, HeldValue, RowParts, ValueRowProps } from '../react/value-row.ts';
export { HELD_MESSAGES } from '../react/held-messages.ts';
export type { HeldMessages } from '../react/held-messages.ts';
export { Keyframe } from '../react/keyframe.ts';
export type { KeyframeProps, RenderProp } from '../react/keyframe.ts';
export type { MenuEntry, MenuItem } from '../react/menu.ts';
export { Timeline, timelineLines } from '../react/timeline.ts';
export type { BarSpan, GroupMove, TimelineFoot, TimelineGroup, TimelineParts, TimelineProps, TimelineRow, TimelineTarget } from '../react/timeline.ts';
export type { BarProps, KeyProps, TrackProps } from '../react/timeline-rows.ts';
export { Ruler, Playhead } from '../react/timeline-ruler.ts';
export type { PlayheadProps, RulerProps } from '../react/timeline-ruler.ts';
export { Transport } from '../react/transport.ts';
export type { PlayState, TransportProps, TransportReady } from '../react/transport.ts';
export { KeyPopover } from '../react/key-popover.ts';
export type { KeyEasingSlot, KeyPopoverProps } from '../react/key-popover.ts';
export { FoldStrip } from '../react/fold-strip.ts';
export type { FoldStripProps, StripSpan } from '../react/fold-strip.ts';
export type { TimelineMessages } from '../react/timeline-messages.ts';
// What stands on a timeline's moments: markers and the span that loops; a tempo's beats, with their arithmetic, which
// needs neither React nor a page. Their words are MOMENTS_MESSAGES, replaced through MessagesProvider's `moments`.
export { Markers } from '../react/markers.ts';
export type { Marker, MarkersActs, MarkersProps, WorkArea } from '../react/markers.ts';
export type { MarkerField } from '../react/marker-popover.ts';
export { Beats } from '../react/beats.ts';
export type { BeatsProps } from '../react/beats.ts';
export { beatsIn, nearestBeat, offBeat } from '../time/beats.ts';
export type { Beat, Tempo } from '../time/beats.ts';
export { MOMENTS_MESSAGES } from '../react/moments-messages.ts';
export type { MomentsMessages } from '../react/moments-messages.ts';
// The editor's frame: the shell, the panel group and its edges, tabs, the context menu and its registry, the bar.
export { EditorShell, useEditorShell } from '../react/editor-shell.ts';
export type { EditorShellProps, ShellForm, ShellKeys, ShellPhone } from '../react/editor-shell.ts';
export { PanelGroup, PanelGroupDock, PanelGroupFill } from '../react/panel-group.ts';
export type { LayoutWhy, PanelGroupDockProps, PanelGroupProps, PanelLayout } from '../react/panel-group.ts';
export { Tabs, TabsPanel } from '../react/tabs.ts';
export type { Tab, TabsProps } from '../react/tabs.ts';
export { ContextMenuProvider, defineMenus, FIELD_COMMANDS, useContextMenu, useOwnMenu } from '../react/context-menu.ts';
export type { Command, ContextMenuProviderProps, MenuDefinition, MenuLine, MenuRegistry, MenuRule, MenuTarget, OwnMenu } from '../react/context-menu.ts';
export type { OwnMenuOptions } from '../react/context-menu.ts';
export { TopBar } from '../react/top-bar.ts';
export type { TopBarAction, TopBarAdd, TopBarProps, TopBarShed } from '../react/top-bar.ts';
export { FRAME_MESSAGES } from '../react/frame-messages.ts';
export type { FrameMessages } from '../react/frame-messages.ts';
// The inspector's housing (what is chosen: its tabs, its subject, its search, its status) and the rail it folds to. Its
// words are INSPECTOR_MESSAGES, replaced through MessagesProvider's `inspector`. Then what is still coming and what is
// being done, and a key as the platform writes it (its spoken names are KEYS_MESSAGES, through `keys`).
export { Inspector, InspectorFound } from '../react/inspector.ts';
export { InspectorRail } from '../react/inspector-rail.ts';
export type { InspectorFoundProps, InspectorProps, InspectorRailProps, InspectorSearch, InspectorStatus, InspectorSubject } from '../react/inspector.ts';
export { INSPECTOR_MESSAGES } from '../react/inspector-messages.ts';
export type { InspectorMessages } from '../react/inspector-messages.ts';
export { Skeleton, SkeletonRows } from '../react/skeleton.ts';
export type { SkeletonProps, SkeletonRowsProps } from '../react/skeleton.ts';
export { Spinner } from '../react/spinner.ts';
export type { SpinnerProps } from '../react/spinner.ts';
export { KeyHint } from '../react/key-tiles.ts';
export type { KeyHintProps } from '../react/key-tiles.ts';
export { usePlatform } from '../react/key-hint.ts';
export { formatKeys, saidKeys } from '../react/key-format.ts';
export type { Platform } from '../react/key-format.ts';
export { KEYS_MESSAGES } from '../react/keys-sheet-messages.ts';
export type { KeyMessages } from '../react/keys-messages.ts';
// The layers: the tree, its row, and the rail it folds to. Their words are LAYERS_MESSAGES, replaced through
// MessagesProvider's `layers`.
export { Layers } from '../react/layer-tree.ts';
export type { KindHue, LayerFlag, LayerKind, LayerMarks, LayerNode, LayerPlace, LayerTag, LayersProps } from '../react/layer-tree.ts';
export { LayerRow } from '../react/layer-row.ts';
export type { LayerRowProps } from '../react/layer-row.ts';
// Where a long name is cut in its middle: for a list of your own whose names give way as a layer's does.
export { middleCut } from '../react/middle-cut.ts';
export { LayersRail } from '../react/layers-rail.ts';
export type { LayersRailProps } from '../react/layers-rail.ts';
export { LAYERS_MESSAGES } from '../react/layers-messages.ts';
export type { LayersMessages } from '../react/layers-messages.ts';
// Choosing by looking: tiles, a card and its budget of live pictures, the library browser, options offered at rest.
export { Tiles } from '../react/tiles.ts';
export type { TileItem, TileState, TilesProps } from '../react/tiles.ts';
export { StyleTiles } from '../react/style-tiles.ts';
export type { StyleItem, StyleTilesProps } from '../react/style-tiles.ts';
export { Card } from '../react/card.ts';
export type { CardProps } from '../react/card.ts';
export { BeforeAfter } from '../react/before-after.ts';
export type { BeforeAfterProps } from '../react/before-after.ts';
export { LiveLimit, useLive } from '../react/live-limit.ts';
export type { PictureSlot, PictureState } from '../react/live-limit.ts';
export { LibraryBrowser } from '../react/library-browser.ts';
export type { LibraryAnswer, LibraryBrowserProps, LibraryItem, LibraryKind, LibraryMoreState, LibraryPictureState, LibraryView } from '../react/library-browser.ts';
export type { LibraryControl, LibraryControls, LibraryFilter, LibraryGroup, LibraryKindGroup, LibraryPlace } from '../react/library-model.ts';
export { useOverlay } from '../react/use-overlay.ts';
export type { OverlayOptions } from '../react/use-overlay.ts';
export { RestOptions } from '../react/rest-options.ts';
export type { RestOption, RestOptionsProps } from '../react/rest-options.ts';
export { LOOKING_MESSAGES } from '../react/looking-messages.ts';
export type { LookingMessages } from '../react/looking-messages.ts';
// Choosing and typing: one of a few words, one of many, on or off, and words themselves. Each stands alone or as the
// control of a ValueRow.Custom, whose name, key state and menu it joins.
export { Segmented } from '../react/segmented.ts';
export type { SegmentedOption, SegmentedProps } from '../react/segmented.ts';
export { Select } from '../react/select.ts';
export type { SelectEntry, SelectOption, SelectProps } from '../react/select.ts';
export { CHOICE_MESSAGES } from '../react/choice-messages.ts';
export type { ChoiceMessages } from '../react/choice-messages.ts';
export { Checkbox, Switch } from '../react/toggle.ts';
export type { CheckboxProps, SwitchProps, ToggleBaseProps } from '../react/toggle.ts';
export { TextField, Textarea } from '../react/text-field.ts';
export type { FieldBaseProps, TextFieldProps, TextareaProps } from '../react/text-field.ts';
// Several choices at once, and one item of a list of a thing's parts. Their words are LISTS_MESSAGES, replaced through
// MessagesProvider's `lists`.
export { Chips } from '../react/chips.ts';
export type { ChipOption, ChipsBaseProps, ChipsProps } from '../react/chips.ts';
export { ListItem, ListItems } from '../react/list-item.ts';
export type { ListItemProps, ListItemsProps } from '../react/list-item.ts';
export { LISTS_MESSAGES } from '../react/lists-messages.ts';
export type { ListsMessages } from '../react/lists-messages.ts';
// Numbers in other shapes: an angle on its dial, two numbers of one thing with the link that keeps their proportion, a
// from and a to on one track. Their words are NUMBERS_MESSAGES, replaced through MessagesProvider's `numbers`.
export { Angle } from '../react/angle.ts';
export type { AngleProps } from '../react/angle.ts';
export { Pair } from '../react/pair.ts';
export type { PairProps, PairSide } from '../react/pair.ts';
export { ValueRange } from '../react/value-range.ts';
export type { ValueRangeProps } from '../react/value-range.ts';
export { NUMBERS_MESSAGES } from '../react/numbers-messages.ts';
export type { NumbersMessages } from '../react/numbers-messages.ts';
// Colour: a swatch, the picker, and a colour in its row; the consumer's named colours given once to all of them; and
// colour's arithmetic, which needs neither React nor a page.
export { Swatch } from '../react/swatch.ts';
export type { SwatchProps } from '../react/swatch.ts';
export { ColourPicker } from '../react/colour-picker.ts';
export type { ColourOffers, ColourPickerProps } from '../react/colour-picker.ts';
export type { PickFromScreen } from '../react/screen-pick.ts';
export { ColourValue } from '../react/colour-value.ts';
export type { ColourValueProps } from '../react/colour-value.ts';
export { PaletteProvider, letGo, resolveColour, usePalette } from '../react/palette-context.ts';
export type { LinkedColour, PaletteColour } from '../react/palette-context.ts';
export { COLOUR_MESSAGES } from '../react/colour-messages.ts';
export type { ColourMessages } from '../react/colour-messages.ts';
export { contrast, fromHsv, fromOklab, fromOklch, inGamut, mostChroma, parseColour, toGamut, toHex, toHsv, toOklab, toOklch } from '../colour/colour.ts';
export type { Hsv, Oklab, Oklch, Rgba } from '../colour/colour.ts';
// Pictures and type: one picture as a value; the point of it kept in view, and its crop; a font chosen from the
// application's list, each family in its own face. Their words are PICTURES_MESSAGES, replaced through
// MessagesProvider's `pictures`.
export { PictureField } from '../react/picture-field.ts';
export type { PictureFieldProps, PictureInfo } from '../react/picture-field.ts';
export { Focus, keptBox } from '../react/focus-point.ts';
export type { Crop, FocusProps, FocusValue } from '../react/focus-point.ts';
export { FontPicker, searchFonts } from '../react/font-picker.ts';
export type { FaceLoad, FontFamily, FontFilters, FontGroup, FontPickerProps } from '../react/font-picker.ts';
export { PICTURES_MESSAGES } from '../react/pictures-messages.ts';
export type { CropEdge, PicturesMessages } from '../react/pictures-messages.ts';
// What is said in a chat: a talk and its turns, and the three parts that some turns are made of, for work that goes on,
// a choice between pictures, and jobs that take a while. The words are CHAT_MESSAGES, replaced through
// MessagesProvider's `chat`.
export { Talk } from '../react/talk.ts';
export type { TalkProps } from '../react/talk.ts';
export { nextOf } from '../react/talk-model.ts';
export type { Attachment, ChangeLine, Suggestion, TalkHandlers, Turn, TurnState } from '../react/talk-model.ts';
export { Steps } from '../react/steps.ts';
export type { StepsProps, WorkStep, WorkStepState } from '../react/steps.ts';
export { ChoiceTurn } from '../react/choice-turn.ts';
export type { ChoiceTurnProps } from '../react/choice-turn.ts';
export { JobRows } from '../react/job-rows.ts';
export type { Job, JobRowsProps, JobState } from '../react/job-rows.ts';
export { CHAT_MESSAGES } from '../react/chat-messages.ts';
export type { ChatMessages } from '../react/chat-messages.ts';
// What is typed in it: the field a message is written in, with what goes with it.
export { Composer } from '../react/composer.ts';
export type { ComposerProps, ComposerSend } from '../react/composer.ts';
// Over it, the next steps that came with an answer.
export { Suggestions } from '../react/suggestions.ts';
export type { SuggestionsProps } from '../react/suggestions.ts';
// Beside Send, or in a head: who answers.
export { AnswererChip } from '../react/answerer-chip.ts';
export type { AnswererChipProps, AnswererState } from '../react/answerer-chip.ts';
// In a chat's place, or anywhere: a few steps to take before something works.
export { StepsCard } from '../react/steps-card.ts';
export type { CardStep, CardStepState, StepsCardProps } from '../react/steps-card.ts';
// And the window all of it stands in: a column of the page, a window over it, folded to its field, or a sheet.
export { Chat } from '../react/chat.ts';
export type { ChatBounds, ChatDock, ChatHousing, ChatPlace, ChatProps } from '../react/chat.ts';
// The round button it can be folded to, and by itself in a page that keeps its chat elsewhere.
export { ChatButton } from '../react/chat-button.ts';
export type { ChatButtonProps, ChatButtonState } from '../react/chat-button.ts';

// The chats there are: a search, New chat, and rows in groups, each opened, renamed, pinned and taken away.
export { ChatList } from '../react/chat-list.ts';
export type { ChatGroup, ChatListProps, ChatSummary } from '../react/chat-list.ts';
// How things move: a spring by how long it feels and how much it bounces, and a stagger, which of several things goes
// when. Their words are MOTION_MESSAGES, replaced through MessagesProvider's `motion`. With them the sums they are worked
// out by, with nothing in them of React or of a page (a bundler takes them alone; in plain Node this entry needs React):
// a spring by its feel, what it does on its way, each thing's start, and the pace a start that is pulled asks for.
export { SpringPad } from '../react/spring-pad.ts';
export type { SpringPadProps } from '../react/spring-pad.ts';
export { StaggerPad } from '../react/stagger-pad.ts';
export type { StaggerPadProps } from '../react/stagger-pad.ts';
export { MOTION_MESSAGES } from '../react/motion-messages.ts';
export type { MotionMessages } from '../react/motion-messages.ts';
export { feltOf, springByFeel, springFacts } from '../time/felt.ts';
export type { SpringFacts } from '../time/felt.ts';
export { pullOf } from '../react/stagger-draw.ts';
export type { StaggerPull } from '../react/stagger-draw.ts';
export { staggerRanks, staggerStarts } from '../time/stagger.ts';
export type { Stagger, StaggerOrder } from '../time/stagger.ts';
// A gradient's stops, and their sums, which need neither React nor a page.
export { Stops } from '../react/stops.ts';
export type { StopsProps } from '../react/stops.ts';
export { addStop, evenStops, fewerStops, moveStop, orderStops, recolourStop, removeStop, resolveStops, sampleStops, stopsToCSS } from '../colour/stops.ts';
export type { ColourStop } from '../colour/stops.ts';
// The surfaces that answer: a question or a form over the page, the question with two answers before what cannot be taken
// back, and the line that says what was done and can undo it. Their words are OVERLAYS_MESSAGES, replaced through
// MessagesProvider's `overlays`.
export { Dialog } from '../react/dialog.ts';
export type { DialogProps } from '../react/dialog.ts';
export { Confirm, useConfirm } from '../react/confirm.ts';
export type { ConfirmOptions, ConfirmProps } from '../react/confirm.ts';
export { Toaster, useToast } from '../react/toast.ts';
export type { ToasterProps, ToastOptions, Toasts, ToastTone } from '../react/toast.ts';
export { Badge } from '../react/badge.ts';
export type { BadgeProps } from '../react/badge.ts';
export { EmptyState } from '../react/empty-state.ts';
export type { EmptyStateProps } from '../react/empty-state.ts';
export { OVERLAYS_MESSAGES } from '../react/overlays-messages.ts';
export type { OverlaysMessages } from '../react/overlays-messages.ts';
// The consumer's named colours in a list: added, renamed, recoloured, put in order and deleted, each one act. Its words are
// PALETTE_MESSAGES, replaced through MessagesProvider's `colour` with the other colour parts'.
export { Palette } from '../react/palette.ts';
export type { PaletteProps } from '../react/palette.ts';
export type { PaletteGroup } from '../react/palette-context.ts';
export { PALETTE_MESSAGES } from '../react/palette-messages.ts';
export type { PaletteMessages } from '../react/palette-messages.ts';
// Keys: the one place a key is bound, by what it types on the keyboard in hand; the table of an application's keys, checked as it
// is defined, and the provider that gives it to every binding and to the button beside one; and the sheet that shows them all.
// Its words are KEYS_MESSAGES too.
export { useKeys, useQuietKeys } from '../react/use-keys.ts';
export type { KeyBinding, KeyHandler, UseKeysOptions } from '../react/use-keys.ts';
export { matchKeys } from '../react/match-keys.ts';
export type { KeyFacts, KeyPress } from '../react/match-keys.ts';
export { defineKeys, keyClashes } from '../react/key-table.ts';
export type { KeyClash, KeyRow, KeySettled, KeyTable, KeyTableDefinition } from '../react/key-table.ts';
export { KeysProvider, useKeyTable, useRunCommand } from '../react/keys-provider.ts';
export type { KeysProviderProps } from '../react/keys-provider.ts';
export { KeysSheet } from '../react/keys-sheet.ts';
export type { KeysSheetProps } from '../react/keys-sheet.ts';

// The curves of a Timeline's values, in place of its rows and in their lanes: the curve editor (in the react entry)
// under the timeline's own ruler, playhead and zoom.
export { CurvesView } from '../react/curves-view.ts';
export type { CurvesViewProps } from '../react/curves-view.ts';

// What a large piece still waits for: a store that every loader tells, the badge and the list that read it, and the ring
// for any part that knows its share. The store needs neither React nor a page. Their words are FEEDBACK_MESSAGES,
// replaced through MessagesProvider's `feedback`.
export { createReadiness } from '../react/readiness-store.ts';
export type { Need, NeedState, Readiness, ReadinessOptions, ReadinessSnapshot } from '../react/readiness-store.ts';
export { useReadiness } from '../react/use-readiness.ts';
export { ReadinessBadge } from '../react/readiness-badge.ts';
export type { ReadinessBadgeProps } from '../react/readiness-badge.ts';
export { ReadinessList } from '../react/readiness-list.ts';
export type { ReadinessKind, ReadinessListProps } from '../react/readiness-list.ts';
export { ProgressRing } from '../react/progress-ring.ts';
export type { ProgressRingProps } from '../react/progress-ring.ts';
export { FEEDBACK_MESSAGES } from '../react/feedback-messages.ts';
export type { FeedbackMessages } from '../react/feedback-messages.ts';
// The command palette: one field over the window for doing and going, over the commands of the menus' registry and whatever else the
// application lists. Its words are COMMAND_MESSAGES, replaced through MessagesProvider's `overlays` with the other surfaces'. With it,
// how well a row answers what is typed, a sum with nothing in it of React or of a page.
export { CommandPalette } from '../react/command-palette.ts';
export type { CommandPaletteProps, PaletteItem, PaletteSource } from '../react/command-palette.ts';
export { scorePaletteItem } from '../react/command-find.ts';
export { COMMAND_MESSAGES } from '../react/command-messages.ts';
export type { CommandMessages } from '../react/command-messages.ts';
// The whole film: its scenes on one strip under their acts, in a Timeline in place of its rows or alone; where a
// moment stands on that strip, as pure functions; and the whole length as a map with a window over the part in view, of
// a film's scenes, of a Timeline's lanes or of your own. Their words are SCENES_MESSAGES, replaced through
// MessagesProvider's `scenes`.
export { ScenesView } from '../react/scenes-view.ts';
export type { ScenesViewProps } from '../react/scenes-view.ts';
export type { SceneSnap, SceneSnapAt } from '../react/scene-hands.ts';
export type { ScenePictureState, SceneReady, SceneState } from '../react/scene-tile.ts';
export { filmT, filmX, placeScenes, sceneHits } from '../react/scene-places.ts';
export type { Act, Scene, SceneLength, ScenePlaces } from '../react/scene-places.ts';
export { SCENES_MESSAGES } from '../react/scenes-messages.ts';
export type { ScenesMessages } from '../react/scenes-messages.ts';
export { Minimap } from '../react/minimap.ts';
export type { MinimapProps, MinimapSpan } from '../react/minimap.ts';
// Where one is in an application: its side, whole or a rail, beside its main area, and a phone's bar of places in its
// stead; and over that bar, what can be done with the thing in hand. Their words are PLACES_MESSAGES, replaced through
// MessagesProvider's `places`. Scrollbars is for a whole page, and only where it asks.
export { SideNav } from '../react/side-nav.ts';
export type { SideNavGroup, SideNavItem, SideNavProps } from '../react/side-nav.ts';
export { SideNavShell, useSideNavShell } from '../react/side-nav-shell.ts';
export type { SideNavRange, SideNavShellProps } from '../react/side-nav-shell.ts';
export { TabBar } from '../react/tab-bar.ts';
export type { TabBarItem, TabBarProps } from '../react/tab-bar.ts';
export { ToolRail } from '../react/tool-rail.ts';
export type { Tool, ToolRailProps } from '../react/tool-rail.ts';
export { Scrollbars, useSidewaysWheel } from '../react/scrollbars.ts';
export type { ScrollbarsProps } from '../react/scrollbars.ts';
export type { PlaceState } from '../react/nav-place.ts';
export { PLACES_MESSAGES } from '../react/places-messages.ts';
export type { PlacesMessages } from '../react/places-messages.ts';

// The transitions between a film's scenes, on the cuts of a ScenesView's strip: how long each is, where its cut falls
// and how it eases; the kinds, and what plays, are yours. Its words are TRANSITIONS_MESSAGES, replaced through
// MessagesProvider's `transitions`.
export { TransitionLane } from '../react/transition-lane.ts';
export type { CutMove, Join, JoinKind, TransitionLaneProps } from '../react/transition-lane.ts';
export { joinMost } from '../react/scene-places.ts';
export { TRANSITIONS_MESSAGES } from '../react/transitions-messages.ts';
export type { TransitionsMessages } from '../react/transitions-messages.ts';
// A look: how a label is painted, as plain data (stored, pasted, checked for contrast, written out as CSS and as JSX, all
// without React or a page); Plate, any element painted by one; and Label, words that are a tag, a button or a link by what
// they are given. A look's type has a longer name here: Look is where a CanvasView looks (canvas-math.ts).
export { LOOK_MOST, LOOK_RANGES, parseLook, readLook } from '../looks/look.ts';
export type { Look as LabelLook, LookColour, LookFault, LookFill, LookGlass, LookIcon, LookLine, LookPaint, LookRing, LookShadow, LookShape, LookStop, LookWords } from '../looks/look.ts';
export { readable, sampleLook, stepOf } from '../looks/look-sums.ts';
export type { Readable } from '../looks/look-sums.ts';
export { lookCss, lookJsx, lookVars, PLATE_RULES } from '../looks/look-css.ts';
export type { LookVars } from '../looks/look-css.ts';
export { PLAIN_LOOKS } from '../looks/plain-looks.ts';
export type { PlainLook } from '../looks/plain-looks.ts';
export { Plate } from '../react/plate.ts';
export type { PlateProps } from '../react/plate.ts';
export { Label } from '../react/label.ts';
export type { LabelBase, LabelProps } from '../react/label.ts';
// Looks made and chosen by hand: a look in its states as plain data, looks to choose from on one's own words, a look's shadows
// as a list, and one look made in each of its states.
export { lookIn, lookStatesCss, readLookStates } from '../looks/look-states.ts';
export type { LookChange, LookState, LookStates } from '../looks/look-states.ts';
export { LookTiles } from '../react/look-tiles.ts';
export type { LookItem, LookTilesProps } from '../react/look-tiles.ts';
export { ShadowList } from '../react/shadow-list.ts';
export type { ListedShadow, ShadowListProps, ShadowRow } from '../react/shadow-list.ts';
export { LookEditor } from '../react/look-editor.ts';
export type { LookEditorProps, LookGroup, LookRow } from '../react/look-editor.ts';
export type { LookColourRow, LookRowSays } from '../react/look-rows.ts';
export { LOOKS_MESSAGES } from '../react/looks-messages.ts';
export type { LooksMessages } from '../react/looks-messages.ts';
export { iconByName } from '../react/icon-by-name.ts';
// A picture looked at, and what stands on it: the view that fits, zooms and pans it, with its read-out; what is where on
// it, as the application answers; what is chosen, moved, resized and turned; and the arithmetic of boxes, turned and in
// groups that are. Their words are CANVAS_MESSAGES, replaced through MessagesProvider's `canvas`.
export { CanvasView, CanvasViewProvider, CanvasViewZoom, useCanvasView } from '../react/canvas-view.ts';
export type { CanvasViewNow, CanvasViewProps, CanvasViewZoomProps, Drawn, Guide, HowSeen } from '../react/canvas-view.ts';
export { CanvasRulers } from '../react/canvas-rulers-alone.ts';
export type { CanvasRulersProps } from '../react/canvas-rulers-alone.ts';
export { createBoxHitTest, outermost } from '../react/hit-test.ts';
export type { Box, BoxHitOptions, BoxThing, HitTest, Point } from '../react/hit-test.ts';
export { boundsOf, boxesOverlap, boxFromShares, boxHolds, boxToPixels, boxToShares, cornersOf, distanceTo, intoGroup, outOfGroup } from '../react/canvas-math.ts';
export type { Area, Look, Size } from '../react/canvas-math.ts';
export { SelectionBox } from '../react/selection-box.ts';
export type { SelectionBoxProps } from '../react/selection-box.ts';
export { TurnHandle } from '../react/turn-handle.ts';
export type { TurnHandleProps } from '../react/turn-handle.ts';
// What a finger covers on a picture, over it, painted by the application: for a point of its own (the parts above have theirs).
export { useLoupe } from '../react/loupe.ts';
export type { Loupe, LoupePaint, LoupePlace } from '../react/loupe.ts';
// How a floating part of an application's own is seen to go, as the parts here do: gone at once, and a picture of it left.
export { useLeaving } from '../react/leaving.ts';
export type { LeavingOptions } from '../react/leaving.ts';
export { invertTransform, transformBox } from '../react/canvas-transform.ts';
export type { HandleAt, Transform } from '../react/canvas-transform.ts';
export type { HowChosen } from '../react/press-rules.ts';
// What a part that stands on a picture beside these is written to: what lines a box up as it is moved, and who a press is
// offered to. Types alone: how such a part is given to the picture is POP UI's own so far.
export type { SnapEdge, SnapEdges, Snapper } from '../react/canvas-snap.ts';
export type { Cursor, Grab, Spot, Taker } from '../react/canvas-press.ts';
export type { MenuPlace } from '../react/part-menu.ts';
export { CANVAS_MESSAGES } from '../react/canvas-messages.ts';
export type { CanvasMessages } from '../react/canvas-messages.ts';
