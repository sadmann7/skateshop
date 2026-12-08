import {
  type ChangeDetails,
  createChange,
  createReorder,
  definePrimitive,
  type ReorderDraft,
  type ReorderMessage,
  type ReorderOrientation,
  type ReorderReason,
} from "@ui-sdk/core";

export interface SortableOptions {
  /** The item keys in their current order. */
  value?: string[];
  /** The order to start with when the order isn't controlled. */
  defaultValue?: string[];
  /** Called once with the new order when an item drops somewhere new. */
  onValueChange?: (
    value: string[],
    details: ChangeDetails<ReorderReason>,
  ) => void;
  /** How the items run, which picks the arrow keys and how a drag finds its place. */
  orientation?: ReorderOrientation;
  /** The name screen readers hear for an item. */
  getItemLabel?: (key: string) => string | undefined;
  /** The sentence screen readers hear for each step of a move. */
  getMessage?: (message: ReorderMessage) => string;
}

export interface SortableState {
  value: string[];
  moving: ReorderDraft | null;
  orientation: ReorderOrientation;
}

export const sortable = definePrimitive({
  name: "sortable",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    orientation: "string",
    getItemLabel: "callback",
    getMessage: "callback",
  },
  controlled: ["value"],
  state: (options: SortableOptions): SortableState => ({
    value: options.value ?? options.defaultValue ?? [],
    moving: null,
    orientation: options.orientation ?? "vertical",
  }),
  sync: (options) => ({
    ...(options.value === undefined ? {} : { value: options.value }),
    orientation: options.orientation ?? "vertical",
  }),
  api: (context) => {
    const change = createChange(context);
    return {
      reorder: createReorder<SortableState>(context, {
        slot: "item",
        key: "value",
        draft: "moving",
        orientation: () => context.store.get().orientation,
        label: (key) => context.options().getItemLabel?.(key),
        message: (message) => {
          const getMessage = context.options().getMessage;
          return getMessage ? getMessage(message) : defaultMessage(message);
        },
        set: (value, details) => change("value", value, details),
      }),
    };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      role: "list",
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
    }),
    item: slot<{ value: string }, { isDragging: boolean; isMoving: boolean }>({
      props: { value: "string" },
      role: "listitem",
      state: (state, { api, key }) => ({
        isDragging: api.reorder.dragging(state, key),
        isMoving: api.reorder.moving(state, key),
      }),
      attrs: (state, { api, key }) => ({
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
      }),
      on: {
        pointerdown: (event, { api, key }) =>
          api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        type: "button",
        "aria-pressed": String(api.reorder.moving(state, key)),
        "data-moving": api.reorder.moving(state, key) ? "" : undefined,
        style: "touch-action:none",
      }),
      on: {
        keydown: (event, { api, key }) => {
          api.reorder.keydown(event, key);
        },
      },
    }),
  }),
});

function defaultMessage({ type, label, position, total }: ReorderMessage) {
  if (type === "grab") {
    return `Picked up ${label}, position ${position} of ${total}. Use the arrow keys to move it, Space to drop it, or Escape to cancel.`;
  }
  if (type === "move") return `${label}, position ${position} of ${total}.`;
  if (type === "drop")
    return `Dropped ${label} at position ${position} of ${total}.`;
  return `${label} put back at position ${position} of ${total}.`;
}
