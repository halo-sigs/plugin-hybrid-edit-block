<script setup lang="ts">
import {
  ref,
  onMounted,
  onBeforeUnmount,
  watch,
  nextTick,
  computed,
} from "vue";
import type { EditorView, KeyBinding, ViewUpdate } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { PreviewRenderer } from "./preview-renderer";
import { VButton } from "@halo-dev/components";
import {
  Selection,
  TextSelection,
  NodeRangeSelection,
  undo,
  redo,
  isActive,
  NodeViewWrapper,
  nodeViewProps,
} from "@halo-dev/richtext-editor";
import MingcuteRightSmallFill from "~icons/mingcute/right-small-fill";
import type { Line, SelectionRange } from "@codemirror/state";
import { fetchSettings } from "../utils/settings";
import { loadLanguageExtensions } from "./language-extensions";
import {
  isHybridBlockActive,
  isHybridBlockNodeSelection,
} from "./hybrid-block-selection";
const props = defineProps(nodeViewProps);

const editorContainerRef = ref<HTMLElement>();
const previewContainerRef = ref<HTMLElement>();

const isPreviewMode = ref(true);
const isSplitMode = ref(true);

const collapsed = computed<boolean>({
  get: () => {
    return props.node.attrs.collapsed || false;
  },
  set: (collapsed: boolean) => {
    props.updateAttributes({ collapsed: collapsed });
  },
});
const blockType = computed<string>(
  () => props.extension.options.blockType || "html"
);
const blockLabel = computed<string>(() => {
  switch (blockType.value) {
    case "html":
      return "HTML";
    case "markdown":
      return "Markdown";
    default:
      return blockType.value;
  }
});

let cm: EditorView | undefined;
let updating = false;
let previewRenderer: PreviewRenderer | undefined;
let codeMirrorCreationToken = 0;
let defaultModeLoadToken = 0;

type IsCurrentDefaultMode = () => boolean;

const invalidateDefaultModeLoad = () => {
  defaultModeLoadToken++;
};

const togglePreviewMode = () => {
  invalidateDefaultModeLoad();

  if (isSplitMode.value) {
    toggleSplitMode();
  }

  if (isPreviewMode.value) {
    isPreviewMode.value = false;
    nextTick(() => {
      void selectNode();
    });
  } else {
    isPreviewMode.value = true;
    destroyCodeMirror();
    nextTick(() => {
      updateStandalonePreview();
    });
    props.editor.view.focus();
  }
};

const toggleSplitMode = () => {
  invalidateDefaultModeLoad();

  if (isSplitMode.value) {
    isSplitMode.value = false;
    isPreviewMode.value = true;

    destroyCodeMirror();

    nextTick(() => {
      updateStandalonePreview();
    });
  } else {
    isSplitMode.value = true;
    isPreviewMode.value = false;

    nextTick(() => {
      void setupSplitView();
    });
  }
};

const handleDoubleClick = () => {
  if (!cm && isPreviewMode.value && !isSplitMode.value) {
    togglePreviewMode();
  }
};

const setupSplitView = async (
  isCurrent: IsCurrentDefaultMode = () => isSplitMode.value
) => {
  if (!editorContainerRef.value || !previewContainerRef.value) {
    return;
  }

  const currentText = cm?.state.doc.toString() || props.node.textContent;

  destroyCodeMirror();

  await createCodeMirror(currentText);

  if (!isCurrent() || !cm || !previewContainerRef.value) {
    return;
  }

  previewRenderer = new PreviewRenderer(
    blockType.value,
    previewContainerRef.value
  );
  updateSplitPreview();

  if (cm && isCurrentNodeSelected()) {
    focusCodeMirror();
  }
};

const applyDefaultMode = async (
  defaultMode: "all" | "edit" | "preview",
  isCurrent: IsCurrentDefaultMode
) => {
  if (!isCurrent()) {
    return;
  }

  destroyCodeMirror();
  previewRenderer = undefined;
  isSplitMode.value = defaultMode === "all";
  isPreviewMode.value = defaultMode === "preview";

  await nextTick();
  if (!isCurrent()) {
    return;
  }

  if (defaultMode === "all") {
    await setupSplitView(isCurrent);
    return;
  }

  if (defaultMode === "edit") {
    await createCodeMirror(props.node.textContent);
    if (isCurrent() && cm && isCurrentNodeSelected()) {
      focusCodeMirror();
    }
    return;
  }

  updateStandalonePreview();
};

const updateSplitPreview = () => {
  if (!isSplitMode.value || !cm || !previewRenderer) return;

  const currentText = cm.state.doc.toString();
  previewRenderer.render(currentText);
};

const updateStandalonePreview = () => {
  if (!previewContainerRef.value) return;

  const currentText = cm?.state.doc.toString() || props.node.textContent;

  previewRenderer = new PreviewRenderer(
    blockType.value,
    previewContainerRef.value
  );

  previewRenderer.render(currentText);
};

const createCodeMirror = async (doc: string): Promise<void> => {
  if (!editorContainerRef.value) {
    return;
  }

  const token = ++codeMirrorCreationToken;

  // CodeMirror and its language packages are heavy, so they are loaded on
  // demand when a hybrid edit block actually mounts its embedded editor.
  const [
    { EditorView, keymap, drawSelection },
    { defaultKeymap },
    { syntaxHighlighting },
    { autocompletion },
  ] = await Promise.all([
    import("@codemirror/view"),
    import("@codemirror/commands"),
    import("@codemirror/language"),
    import("@codemirror/autocomplete"),
  ]);
  const languageExtensions = await loadLanguageExtensions(
    blockType.value,
    props.extension.options.languageOptions
  );

  if (token !== codeMirrorCreationToken) {
    return;
  }

  const tokenTheme = EditorView.theme({
    "&": {
      color: "var(--ui-color-foreground)",
      backgroundColor: "transparent",
      colorScheme: "inherit",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-scroller": {
      fontFamily: "var(--ui-font-mono)",
      fontSize: "var(--ui-control-font-size-md)",
    },
    ".cm-content": {
      caretColor: "var(--ui-color-foreground)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--ui-color-foreground)",
    },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      {
        backgroundColor: "var(--ui-color-selection-background)",
      },
    ".cm-activeLine": {
      backgroundColor: "var(--ui-color-surface-muted)",
    },
    ".cm-gutters": {
      backgroundColor: "var(--ui-color-surface-subtle)",
      color: "var(--ui-color-foreground-muted)",
      border: "none",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "var(--ui-color-surface-muted)",
      color: "var(--ui-color-foreground)",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--ui-color-surface-elevated)",
      color: "var(--ui-color-foreground)",
      border: "1px solid var(--ui-color-border)",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
      backgroundColor: "var(--ui-color-surface-selected)",
      color: "var(--ui-color-foreground)",
    },
  });

  cm = new EditorView({
    doc,
    extensions: [
      autocompletion(),
      keymap.of([...codeMirrorKeymap(), ...defaultKeymap]),
      drawSelection(),
      tokenTheme,
      syntaxHighlighting(classHighlighter),
      EditorView.updateListener.of((update) => {
        forwardUpdate(update);
        if (
          update.view.hasFocus &&
          (update.focusChanged || update.selectionSet)
        ) {
          syncProseMirrorSelection(update.state.selection.main);
        }
        if (isSplitMode.value && update.docChanged) {
          updateSplitPreview();
        }
      }),
      ...languageExtensions,
    ],
  });

  editorContainerRef.value.innerHTML = "";
  editorContainerRef.value.appendChild(cm.dom);
  updating = false;
};

const destroyCodeMirror = () => {
  codeMirrorCreationToken++;
  if (cm) {
    cm.destroy();
    cm = undefined;
  }
};

const showBubbleMenu = () => {
  const pluginKey = props.extension.options.bubbleMenuPluginKey;
  if (
    !pluginKey ||
    !isHybridBlockActive(props.editor.view.state, props.node.type.name)
  ) {
    return;
  }

  props.editor.view.dispatch(
    props.editor.view.state.tr.setMeta(pluginKey, "show")
  );
};

const syncProseMirrorSelection = (selection: SelectionRange) => {
  const pos = props.getPos?.();
  if (pos === undefined) {
    return;
  }

  const { state } = props.editor.view;
  const from = pos + 1 + selection.from;
  const to = pos + 1 + selection.to;
  if (
    !(state.selection instanceof TextSelection) ||
    state.selection.from !== from ||
    state.selection.to !== to
  ) {
    props.editor.view.dispatch(
      state.tr.setSelection(TextSelection.create(state.doc, from, to))
    );
  }

  showBubbleMenu();
};

const isCurrentNodeSelected = () => {
  const pos = props.getPos?.();
  return (
    pos !== undefined &&
    isHybridBlockNodeSelection(
      props.editor.view.state,
      props.node.type.name,
      pos
    )
  );
};

const focusCodeMirror = () => {
  if (!cm) {
    return;
  }

  cm.focus();
  showBubbleMenu();
};

const selectWholeEditor = (codeMirrorView: EditorView) => {
  const { main } = codeMirrorView.state.selection;
  if (main.from !== 0 || main.to !== codeMirrorView.state.doc.length) {
    return false;
  }

  const { state, dispatch } = props.editor.view;
  const selection = NodeRangeSelection.create(
    state.doc,
    0,
    state.doc.content.size
  );
  dispatch(state.tr.setSelection(selection).scrollIntoView());
  props.editor.view.focus();
  return true;
};

const codeMirrorKeymap = (): KeyBinding[] => {
  const view = props.editor.view;
  return [
    { key: "Mod-a", run: selectWholeEditor },
    { key: "ArrowUp", run: () => maybeEscape("line", -1) },
    { key: "ArrowLeft", run: () => maybeEscape("char", -1) },
    { key: "ArrowDown", run: () => maybeEscape("line", 1) },
    { key: "ArrowRight", run: () => maybeEscape("char", 1) },
    {
      key: "Ctrl-Enter",
      mac: "Cmd-Enter",
      run: () => {
        if (!props.editor.commands.exitCode()) {
          return false;
        }
        view.focus();
        return true;
      },
    },
    {
      key: "Ctrl-z",
      mac: "Cmd-z",
      run: () => undo(view.state, view.dispatch),
    },
    {
      key: "Shift-Ctrl-z",
      mac: "Shift-Cmd-z",
      run: () => redo(view.state, view.dispatch),
    },
    {
      key: "Ctrl-y",
      mac: "Cmd-y",
      run: () => redo(view.state, view.dispatch),
    },
  ];
};

const maybeEscape = (unit: string, dir: number): boolean => {
  if (!cm) {
    return false;
  }
  const { state } = cm;
  const { main } = state.selection;
  let stateMain: SelectionRange | Line = main;
  if (!main.empty) {
    return false;
  }
  if (unit == "line") {
    stateMain = state.doc.lineAt(main.head);
  }
  if (dir < 0 ? stateMain.from > 0 : stateMain.to < state.doc.length) {
    return false;
  }
  const pos = props.getPos?.();
  if (pos === undefined) {
    return false;
  }
  const targetPos = pos + (dir < 0 ? 0 : props.node.nodeSize);
  const selection = Selection.near(
    props.editor.view.state.doc.resolve(targetPos),
    dir
  );
  const tr = props.editor.view.state.tr
    .setSelection(selection)
    .scrollIntoView();
  props.editor.view.dispatch(tr);
  props.editor.view.focus();
  return true;
};

const forwardUpdate = (update: ViewUpdate) => {
  if (!cm) {
    return;
  }
  if (updating || !cm.hasFocus) {
    return;
  }
  if (!update.docChanged) {
    return;
  }

  const pos = props.getPos?.();
  if (pos === undefined) {
    return;
  }

  const pmSel = props.editor.view.state.selection;

  let offset = pos + 1;
  const { main } = update.state.selection;
  const selFrom = offset + main.from;
  const selTo = offset + main.to;

  // docChanged alone is sufficient: a same-length replacement (IME
  // confirmation, browser autocorrect) keeps the caret unmoved, so the
  // translated CM selection equals the PM selection. Dropping the change
  // here desyncs CM and PM and later edits get applied on a stale base.
  if (update.docChanged || pmSel.from != selFrom || pmSel.to != selTo) {
    const tr = props.editor.view.state.tr;
    update.changes.iterChanges((fromA, toA, fromB, toB, text) => {
      if (text.length) {
        tr.replaceWith(
          offset + fromA,
          offset + toA,
          props.editor.view.state.schema.text(text.toString())
        );
      } else {
        tr.delete(offset + fromA, offset + toA);
      }
      offset += toB - fromB - (toA - fromA);
    });
    tr.setSelection(TextSelection.create(tr.doc, selFrom, selTo));
    props.editor.view.dispatch(tr);
  }
};

const selectNode = async () => {
  props.editor.chain().scrollIntoView().run();
  if (!cm) {
    await createCodeMirror(props.node.textContent);
  }
  if (cm) {
    focusCodeMirror();
  }
};

watch(
  () => props.node,
  (newNode) => {
    const nodeCollapsed = newNode.attrs.collapsed || false;
    if (collapsed.value !== nodeCollapsed) {
      collapsed.value = nodeCollapsed;
    }

    if (!isActive(props.editor.view.state, props.node.type.name)) {
      if (props.node.textContent.length === 0) {
        props.editor.chain().deleteCurrentNode().run();
      }
      if (cm) {
        isPreviewMode.value = true;
      }
      destroyCodeMirror();
      return;
    }

    if (!cm) {
      return;
    }

    const newText = newNode.textContent;
    const curText = cm.state.doc.toString();
    if (newText !== curText) {
      let start = 0;
      let curEnd = curText.length;
      let newEnd = newText.length;
      while (
        start < curEnd &&
        curText.charCodeAt(start) === newText.charCodeAt(start)
      ) {
        ++start;
      }
      while (
        curEnd > start &&
        newEnd > start &&
        curText.charCodeAt(curEnd - 1) === newText.charCodeAt(newEnd - 1)
      ) {
        curEnd--;
        newEnd--;
      }
      updating = true;
      try {
        cm.dispatch({
          changes: {
            from: start,
            to: curEnd,
            insert: newText.slice(start, newEnd),
          },
        });
      } finally {
        // The flag must be reset even when dispatch throws (e.g. a diff
        // range landing inside a surrogate pair), otherwise every later
        // forwardUpdate would be skipped forever.
        updating = false;
      }
    }
  },
  { deep: true }
);

onMounted(() => {
  const loadToken = ++defaultModeLoadToken;
  const isCurrent = () => loadToken === defaultModeLoadToken;

  void fetchSettings().then(({ defaultMode }) => {
    return applyDefaultMode(defaultMode, isCurrent);
  });
});

onBeforeUnmount(() => {
  invalidateDefaultModeLoad();
  destroyCodeMirror();
  previewRenderer = undefined;
});
</script>
<template>
  <node-view-wrapper
    class="hybrid-edit-block :uno: mt-3 outline outline-1 outline-border rounded-[var(--ui-radius)] overflow-hidden transition-all"
    contenteditable="false"
  >
    <div
      class=":uno: flex items-center justify-between px-3 py-2 bg-surface-subtle border-b border-border"
      :class="{ ':uno: border-b-0': collapsed }"
    >
      <div
        class=":uno: flex items-center gap-2"
        @click.self="collapsed ? (collapsed = false) : null"
      >
        <button
          class=":uno: flex items-center justify-center w-8 h-8 p-0 bg-transparent border-none rounded-[var(--ui-radius)] cursor-pointer transition-all duration-200 text-foreground-secondary hover:bg-surface-hover active:bg-surface-pressed"
          @click.stop="collapsed = !collapsed"
        >
          <MingcuteRightSmallFill
            class=":uno: w-6 h-6 transition-transform duration-200"
            :class="{ ':uno: rotate-90': !collapsed }"
          />
        </button>
        <span
          class=":uno: text-[length:var(--ui-control-font-size-md)]/[var(--ui-control-line-height-md)] font-[500] text-foreground-secondary"
          >{{ blockLabel }} 编辑块</span
        >
      </div>

      <div class=":uno: flex gap-2">
        <VButton variant="ghost" size="sm" @click="toggleSplitMode">
          {{ isSplitMode ? "退出分屏" : "分屏" }}
        </VButton>
        <VButton v-if="!isSplitMode" size="sm" @click="togglePreviewMode">
          {{ isPreviewMode ? "编辑" : "预览" }}
        </VButton>
      </div>
    </div>

    <div
      :class="[
        isSplitMode
          ? ':uno: flex flex-row gap-[1px] bg-border min-h-[400px]'
          : ':uno: min-h-[2em]',
        isPreviewMode && !isSplitMode ? ':uno: p-3' : '',
      ]"
      :style="{ display: collapsed ? 'none' : '' }"
      @dblclick="handleDoubleClick"
    >
      <template v-if="isSplitMode">
        <div
          ref="editorContainerRef"
          class=":uno: grow shrink basis-1/2 min-w-0 bg-surface overflow-auto flex flex-col"
        ></div>
        <div
          ref="previewContainerRef"
          class=":uno: grow shrink basis-1/2 min-w-0 bg-surface overflow-auto p-3 [&_.html-edited]:pointer-events-none [&_.markdown-edited]:pointer-events-none"
        ></div>
      </template>

      <template v-else>
        <div v-if="!isPreviewMode" ref="editorContainerRef"></div>
        <div v-else ref="previewContainerRef"></div>
      </template>
    </div>
  </node-view-wrapper>
</template>

<style scoped>
@layer halo-plugins.hybrid-edit-block {
  .hybrid-edit-block:not(.ProseMirror-selectednode):not(
      .ProseMirror-selectednoderange
    ):not(.range-fake-selection):hover {
    outline-color: var(--ui-color-primary);
  }

  :deep(.cm-editor) {
    min-height: 10em;
    height: 100%;
    flex: 1;
  }

  :deep(.cm-editor.cm-focused) {
    outline: none;
  }

  :deep(.cm-line) {
    line-height: 1.5rem;
  }

  :deep(.tok-comment),
  :deep(.tok-meta) {
    color: var(--ui-color-foreground-muted);
  }

  :deep(.tok-keyword) {
    color: var(--ui-color-primary-strong);
  }

  :deep(.tok-string),
  :deep(.tok-deleted) {
    color: var(--ui-color-danger-strong);
  }

  :deep(.tok-string2) {
    color: var(--ui-color-warning-strong);
  }

  :deep(.tok-atom),
  :deep(.tok-bool),
  :deep(.tok-number),
  :deep(.tok-literal),
  :deep(.tok-inserted),
  :deep(.tok-typeName),
  :deep(.tok-namespace),
  :deep(.tok-className),
  :deep(.tok-macroName) {
    color: var(--ui-color-success-strong);
  }

  :deep(.tok-variableName),
  :deep(.tok-variableName2),
  :deep(.tok-propertyName),
  :deep(.tok-operator),
  :deep(.tok-labelName),
  :deep(.tok-punctuation) {
    color: var(--ui-color-info-strong);
  }

  :deep(.tok-variableName.tok-definition),
  :deep(.tok-variableName.tok-local),
  :deep(.tok-propertyName.tok-definition) {
    color: var(--ui-color-primary-strong);
  }

  :deep(.tok-link),
  :deep(.tok-url) {
    color: var(--ui-color-link);
    text-decoration: underline;
  }

  :deep(.tok-heading) {
    color: var(--ui-color-foreground);
    font-weight: bold;
    text-decoration: underline;
  }

  :deep(.tok-strong) {
    color: var(--ui-color-foreground);
    font-weight: bold;
  }

  :deep(.tok-emphasis) {
    color: var(--ui-color-foreground);
    font-style: italic;
  }

  :deep(.tok-invalid) {
    color: var(--ui-color-danger);
  }

  :deep(.cm-gutters) {
    border: none;
    line-height: 1.5rem;
    min-width: 2em;
  }

  :deep(.cm-lineNumbers) {
    min-width: 2em;
  }

  :deep(.cm-gutterElement) {
    min-width: 2em;
    text-align: right;
    padding-right: 0.5em;
  }
}
</style>
