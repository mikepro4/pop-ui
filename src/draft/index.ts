// POP UI's draft entry: components that work and are tested but are not yet at the definition of done (CONTRIBUTING.md).
// No promise is made about them: any release may change them. Pin an exact version if you use them. Each moves to the
// react entry, unchanged in behaviour, in the release that brings what it still lacks.
export { Value } from '../react/value.ts';
export type { Controlled, Keyed, ValueProps, ValueState } from '../react/value.ts';
export { ValueRow } from '../react/value-row.ts';
export type { CustomRowProps, RowParts, ValueRowProps } from '../react/value-row.ts';
export { Keyframe } from '../react/keyframe.ts';
export type { KeyframeProps, RenderProp } from '../react/keyframe.ts';
export type { MenuEntry, MenuItem } from '../react/menu.ts';
export { Timeline, timelineLines } from '../react/timeline.ts';
export type { BarSpan, TimelineParts, TimelineProps, TimelineRow, TimelineTarget } from '../react/timeline.ts';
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
export type { InspectorProps, InspectorRailProps, InspectorSearch, InspectorStatus, InspectorSubject } from '../react/inspector.ts';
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
export { KEYS_MESSAGES } from '../react/keys-messages.ts';
export type { KeyMessages } from '../react/keys-messages.ts';
// The layers: the tree, its row, and the rail it folds to. Their words are LAYERS_MESSAGES, replaced through
// MessagesProvider's `layers`.
export { Layers } from '../react/layer-tree.ts';
export type { KindHue, LayerFlag, LayerKind, LayerMarks, LayerNode, LayerPlace, LayerTag, LayersProps } from '../react/layer-tree.ts';
export { LayerRow } from '../react/layer-row.ts';
export type { LayerRowProps } from '../react/layer-row.ts';
export { LayersRail } from '../react/layers-rail.ts';
export type { LayersRailProps } from '../react/layers-rail.ts';
export { LAYERS_MESSAGES } from '../react/layers-messages.ts';
export type { LayersMessages } from '../react/layers-messages.ts';
// Choosing by looking: tiles, a card and its budget of live pictures, the library browser, options offered at rest.
export { Tiles } from '../react/tiles.ts';
export type { TileItem, TileState, TilesProps } from '../react/tiles.ts';
export { Card } from '../react/card.ts';
export type { CardProps } from '../react/card.ts';
export { LiveLimit, useLive } from '../react/live-limit.ts';
export type { PictureSlot, PictureState } from '../react/live-limit.ts';
export { LibraryBrowser } from '../react/library-browser.ts';
export type { LibraryBrowserProps, LibraryItem, LibraryKind, LibraryView } from '../react/library-browser.ts';
export type { LibraryGroup, LibraryKindGroup, LibraryPlace } from '../react/library-model.ts';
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
export { PaletteProvider, resolveColour, usePalette } from '../react/palette-context.ts';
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
