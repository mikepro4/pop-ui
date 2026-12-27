// POP UI's React entry: what the changelog promises to keep. React 19 or later is an optional peer, which this entry and the
// draft one need. By what a part is for, in the order of the docs.

// What every part shares: the shapes of a commit, a gesture, an icon and a place.
export type { Commit, GestureKind, PointerHandlers, UseValue, UseValueOptions, ValueEvents, ValueSpec } from './types.ts';
export type { Align, Anchor, IconLike, RenderProp, Side } from './parts.ts';
export { keepEdits } from './typing.ts';
export { HoldCommits, HOLD_MOST } from './commit-hold.ts';
export type { HoldCommitsProps } from './commit-hold.ts';

// Every word the parts say, in one object that can be replaced. A family's own words stand beside it below.
export { MessagesProvider } from './messages-provider.ts';
export { MESSAGES } from './messages.ts';
export type { Messages } from './messages.ts';

// The hands: a value scrubbed, typed and stepped as one gesture; drags, swipes, fingers and holds; undo; long lists.
export { useValue } from './use-value.ts';
export { usePointerDrag } from './use-pointer-drag.ts';
export type { DragAt, PointerDragOptions } from './use-pointer-drag.ts';
export { useTrackpad } from './use-trackpad.ts';
export type { TrackpadOptions, TrackpadPoint } from './use-trackpad.ts';
export { useTouchView } from './use-touch-view.ts';
export type { TouchViewHandlers, TouchViewOptions } from './use-touch-view.ts';
export { useLongPress } from './use-long-press.ts';
export type { LongPressAt, LongPressHandlers, LongPressOptions } from './use-long-press.ts';
export { useHistory } from './use-history.ts';
export type { History, HistoryOptions, Step, UndoStep } from './use-history.ts';
export { useVirtualRows } from './use-virtual-rows.ts';
export type { VirtualRows, VirtualRowsOptions } from './use-virtual-rows.ts';

// Values: a number and its row, a dial, and a number in other shapes (an angle, two of one thing, a from and a to).
export { Button } from './button.ts';
export type { ButtonProps, ButtonTone } from './button.ts';
export { IconButton } from './icon-button.ts';
export type { IconButtonProps } from './icon-button.ts';
export { Value } from './value.ts';
export type { Controlled, Keyed, ValueProps, ValueState } from './value.ts';
export { ValueRow } from './value-row.ts';
export type { CustomRowProps, HeldValue, RowParts, ValueRowProps } from './value-row.ts';
export { HELD_MESSAGES } from './held-messages.ts';
export type { HeldMessages } from './held-messages.ts';
export { Keyframe } from './keyframe.ts';
export type { KeyframeProps } from './keyframe.ts';
export { Dial } from './dial.ts';
export type { DialProps, NumberPadProps } from './dial.ts';
export { DialField } from './dial-field.ts';
export type { DialFieldProps } from './dial-field.ts';
export { Angle } from './angle.ts';
export type { AngleProps } from './angle.ts';
export { Pair } from './pair.ts';
export type { PairProps, PairSide } from './pair.ts';
export { ValueRange } from './value-range.ts';
export type { ValueRangeProps } from './value-range.ts';
export { NUMBERS_MESSAGES } from './numbers-messages.ts';
export type { NumbersMessages } from './numbers-messages.ts';

// Choosing and typing: one of a few, one of many, on or off, and words. Alone, or as the control of a ValueRow.Custom.
export { Segmented } from './segmented.ts';
export type { SegmentedOption, SegmentedProps } from './segmented.ts';
export { Select } from './select.ts';
export type { SelectEntry, SelectOption, SelectProps } from './select.ts';
export { Checkbox, Switch } from './toggle.ts';
export type { CheckboxProps, SwitchProps, ToggleBaseProps } from './toggle.ts';
export { TextField, Textarea } from './text-field.ts';
export type { FieldBaseProps, TextFieldProps, TextareaProps } from './text-field.ts';
export { CHOICE_MESSAGES } from './choice-messages.ts';
export type { ChoiceMessages } from './choice-messages.ts';

// Time: the timeline and the parts that also stand alone. The model of keys and easing is the entry `/time`.
export { Timeline, timelineLines } from './timeline.ts';
export type { BarSpan, GroupMove, TimelineFoot, TimelineGroup, TimelineParts, TimelineProps, TimelineRow, TimelineTarget } from './timeline.ts';
export type { BarProps, KeyProps, TrackProps } from './timeline-rows.ts';
export { Playhead, Ruler } from './timeline-ruler.ts';
export type { PlayheadProps, RulerProps } from './timeline-ruler.ts';
export { Transport } from './transport.ts';
export type { PlayState, TransportProps, TransportReady } from './transport.ts';
export { KeyPopover } from './key-popover.ts';
export type { KeyEasingSlot, KeyPopoverProps } from './key-popover.ts';
export { FoldStrip } from './fold-strip.ts';
export type { FoldStripProps, StripSpan } from './fold-strip.ts';
export { TIMELINE_MESSAGES } from './timeline-messages.ts';
export type { TimelineMessages } from './timeline-messages.ts';

// Easing: its picture and its row, a library to choose from, a pad, and the curves of several values.
export { EaseGlyph } from './ease-glyph.ts';
export type { EaseGlyphProps } from './ease-glyph.ts';
export { EaseRow } from './ease-row.ts';
export type { EaseRowProps, EaseRowState } from './ease-row.ts';
export { EaseLibrary } from './ease-library.ts';
export type { EaseChoices, EaseLibraryProps, OwnEase } from './ease-library.ts';
export { BezierPad } from './bezier-pad.ts';
export type { BezierPadProps } from './bezier-pad.ts';
export { CurveEditor } from './curve-editor.ts';
export type { CurveEditorProps, CurveSnap, CurveTrack } from './curve-editor.ts';
export { EASE_MESSAGES } from './ease-messages.ts';
export type { EaseMessages } from './ease-messages.ts';

// A picture looked at, and what is chosen, moved, resized, turned and typed on it. What is where on it the application
// answers (a HitTest); the arithmetic of boxes, turned and in groups that are, is here for it.
export { CanvasView, CanvasViewProvider, CanvasViewZoom, useCanvasView } from './canvas-view.ts';
export type { CanvasDrawn, CanvasViewNow, CanvasViewProps, CanvasViewZoomProps, Guide, HowSeen } from './canvas-view.ts';
export { createBoxHitTest, outermost } from './hit-test.ts';
export type { Box, BoxHitOptions, BoxThing, HitTest, Point } from './hit-test.ts';
export { SelectionBox } from './selection-box.ts';
export type { SelectionBoxProps } from './selection-box.ts';
export type { HowChosen } from './press-rules.ts';
export { TextInPlace } from './text-in-place.ts';
export type { TextInPlaceProps } from './text-in-place.ts';
export { useLoupe } from './loupe.ts';
export type { Loupe, LoupePaint, LoupePlace } from './loupe.ts';
export { invertTransform, transformBox } from './canvas-transform.ts';
export type { HandleAt, Transform } from './canvas-transform.ts';
export { boundsOf, boxesOverlap, boxFromShares, boxHolds, boxToPixels, boxToShares, cornersOf, distanceTo, intoGroup, outOfGroup } from './canvas-math.ts';
export type { Area, FramePlace, Size } from './canvas-math.ts';
export { CANVAS_MESSAGES } from './canvas-messages.ts';
export type { CanvasMessages } from './canvas-messages.ts';

// One picture set by handles that stand on it, in shares of its frame; and light made of points of colour.
export { Frame, useFrame } from './frame.ts';
export type { FrameProps, Mods, PictureDrag, View } from './frame.ts';
export { Handle } from './handle.ts';
export type { HandleKind, HandleProps, TagCorner } from './handle.ts';
export { Lights } from './lights.ts';
export type { Light, LightsProps, LightsValue } from './lights.ts';
export { PlainLights } from './plain-lights.ts';
export type { PlainLightsProps } from './plain-lights.ts';
export { drawLights, fieldAt, frameToLights, lightsToFrame } from '../lights/field.ts';
export { PICTURE_MESSAGES } from './picture-messages.ts';
export type { PictureMessages } from './picture-messages.ts';

// Layers: the tree, drawn by the rows in sight, and its row.
export { Layers } from './layer-tree.ts';
export type { KindHue, LayerFlag, LayerKind, LayerMarks, LayerNode, LayerPlace, LayerTag, LayersProps } from './layer-tree.ts';
export { LayerRow } from './layer-row.ts';
export type { LayerRowProps } from './layer-row.ts';
export { LAYERS_MESSAGES } from './layers-messages.ts';
export type { LayersMessages } from './layers-messages.ts';

// The editor's frame: its shell, panels and their sections, a group of panels with edges and rails, tabs; on a phone a
// sheet, a bar of tabs, a rail of tools and the safe areas.
export { EditorShell, useEditorShell } from './editor-shell.ts';
export type { EditorShellProps, ShellForm, ShellKeys, ShellPhone } from './editor-shell.ts';
export { PanelGroup, PanelGroupDock, PanelGroupFill } from './panel-group.ts';
export type { LayoutWhy, PanelGroupDockProps, PanelGroupProps, PanelLayout } from './panel-group.ts';
export { Panel } from './panel.ts';
export type { PanelDock, PanelProps } from './panel.ts';
export { Section } from './section.ts';
export type { SectionProps } from './section.ts';
export { Tabs, TabsPanel } from './tabs.ts';
export type { Tab, TabsProps } from './tabs.ts';
export { Sheet, useSheetStack } from './sheet.ts';
export type { Detent, SheetPage, SheetProps } from './sheet.ts';
export { TabBar } from './tab-bar.ts';
export type { TabBarItem, TabBarProps } from './tab-bar.ts';
export { ToolRail } from './tool-rail.ts';
export type { Tool, ToolRailProps } from './tool-rail.ts';
export { SafeArea, useSafeArea } from './safe-area.ts';
export type { Edge, Insets, SafeAreaProps } from './safe-area.ts';
export type { PlaceState } from './nav-place.ts';
export { FRAME_MESSAGES } from './frame-messages.ts';
export type { FrameMessages } from './frame-messages.ts';
export { PLACES_MESSAGES } from './places-messages.ts';
export type { PlacesMessages } from './places-messages.ts';

// Over the page: menus, and the registry that answers a right click anywhere; windows; what was done, with its Undo.
export { Menu } from './menu.ts';
export type { MenuEntry, MenuItem, MenuProps } from './menu.ts';
export { ContextMenuProvider, defineMenus, FIELD_COMMANDS, useContextMenu, useOwnMenu } from './context-menu.ts';
export type { Command, ContextMenuProviderProps, MenuDefinition, MenuLine, MenuRegistry, MenuRule, MenuTarget, OwnMenu, OwnMenuOptions } from './context-menu.ts';
export type { MenuHow } from './menu-host.ts';
export type { MenuPlace } from './part-menu.ts';
export { Popover } from './popover.ts';
export type { PopoverProps } from './popover.ts';
export { TIP_CLEARS, Tooltip } from './tooltip.ts';
export type { TooltipProps } from './tooltip.ts';
export { Dialog } from './dialog.ts';
export type { DialogProps } from './dialog.ts';
export { Confirm, useConfirm } from './confirm.ts';
export type { ConfirmOptions, ConfirmProps } from './confirm.ts';
export { Toaster, useToast } from './toast.ts';
export type { ToasterProps, ToastOptions, Toasts, ToastTone } from './toast.ts';
export { OVERLAYS_MESSAGES } from './overlays-messages.ts';
export type { OverlaysMessages } from './overlays-messages.ts';

// Small things that say something: how many, what is on its way, and a key as the platform writes it.
export { Badge } from './badge.ts';
export type { BadgeProps } from './badge.ts';
export { Skeleton, SkeletonRows } from './skeleton.ts';
export type { SkeletonProps, SkeletonRowsProps } from './skeleton.ts';
export { Spinner } from './spinner.ts';
export type { SpinnerProps } from './spinner.ts';
export { KeyHint } from './key-tiles.ts';
export type { KeyHintProps } from './key-tiles.ts';
export { usePlatform } from './key-hint.ts';
export { formatKeys, saidKeys } from './key-format.ts';
export type { Platform } from './key-format.ts';
export { KEYS_MESSAGES } from './keys-sheet-messages.ts';
export type { KeyMessages } from './keys-messages.ts';
