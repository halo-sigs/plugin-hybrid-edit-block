import type {
  NodeViewRenderer,
  NodeViewRendererProps,
} from "@halo-dev/richtext-editor";

const INTERACTIVE_NODE_VIEW_SELECTOR =
  ".cm-editor, button, input, select, textarea";

export const codeMirrorNodeViewOptions = {
  // The ProseMirror document is updated explicitly from CodeMirror changes.
  // DOM and selection mutations inside the embedded editor should stay private.
  ignoreMutation: () => true,
  stopEvent: ({ event }: { event: Event }) => {
    const target = event.target;

    return (
      target instanceof Element &&
      !!target.closest(INTERACTIVE_NODE_VIEW_SELECTOR)
    );
  },
};

/**
 * Wraps a node view renderer so that ProseMirror sees no `contentDOM`.
 *
 * Tiptap creates one even without `<NodeViewContent>`, detached from `dom`,
 * which makes ProseMirror re-parse the node as empty whenever it re-reads the
 * DOM. Only ProseMirror is shown `null`, because Tiptap's `ignoreMutation`
 * returns early without a `contentDOM` and would let selection changes bypass
 * `codeMirrorNodeViewOptions`.
 */
export const withoutContentDOM =
  (render: NodeViewRenderer): NodeViewRenderer =>
  (props: NodeViewRendererProps) => {
    const view = render(props);
    const bound = new Map<PropertyKey, unknown>();

    return new Proxy(view, {
      get(target, key) {
        if (key === "contentDOM") {
          return null;
        }
        const value = Reflect.get(target, key);
        if (typeof value !== "function") {
          return value;
        }
        if (!bound.has(key)) {
          bound.set(key, value.bind(target));
        }
        return bound.get(key);
      },
    });
  };
