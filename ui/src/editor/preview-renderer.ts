import contentCss from "@halo-dev/content-css/content.css?inline";
import haloUiPresetCss from "@halo-dev/content-css/presets/halo-ui.css?inline";
import marked from "../utils/markdown";

/**
 * 预览渲染器
 * 负责将 HTML 或 Markdown 内容渲染为预览
 */
export class PreviewRenderer {
  private blockType: string;
  private shadowRoot: ShadowRoot;
  private previewNode: HTMLElement | null = null;
  private lastRenderedContent: string | Node | undefined = undefined;

  constructor(blockType: string, container: HTMLElement) {
    this.blockType = blockType;
    // 创建 Shadow DOM 用于内容隔离
    this.shadowRoot = container.attachShadow({ mode: "closed" });
    this.injectContentStyles();
  }

  private injectContentStyles(): void {
    const style = document.createElement("style");
    style.textContent = `${contentCss}\n${haloUiPresetCss}`;
    this.shadowRoot.appendChild(style);
  }

  /**
   * 渲染内容到预览容器
   *
   * @param content 要渲染的内容（文本或 DOM 节点）
   */
  render(content: string | Node): void {
    if (
      typeof content === "string" &&
      typeof this.lastRenderedContent === "string" &&
      content === this.lastRenderedContent
    ) {
      return;
    }
    this.lastRenderedContent = content;
    this.clearContainer();

    if (typeof content === "string") {
      this.previewNode = this.createPreviewFromText(content);
    } else {
      this.previewNode = content.cloneNode(true) as HTMLElement;
      this.previewNode.classList.add("halo-content");
    }

    this.shadowRoot.appendChild(this.previewNode);
  }

  private createPreviewFromText(text: string): HTMLElement {
    const container = document.createElement("div");

    if (this.blockType === "markdown") {
      container.classList.add("halo-content", "markdown-edited");
      const htmlContent = marked.parse(text || "");
      container.innerHTML = htmlContent;
    } else {
      container.classList.add("halo-content", "html-edited");
      container.innerHTML = text;
    }

    return container;
  }

  private clearContainer(): void {
    this.previewNode?.remove();
    this.previewNode = null;
  }

  setBlockType(blockType: string): void {
    this.blockType = blockType;
    this.lastRenderedContent = undefined;
  }
}
