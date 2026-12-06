export type Content = {
  id: number;
  type: 'page' | 'post';
  permalink: string;
  title: string;
  fields: Record<string, string>;
};

export interface PublishedContentProvider {
  getPublishedContent(type: Content['type'], id: number): Promise<Content | null>;
}

export type Template = {
  key: 'page' | 'single' | 'archive' | 'search' | '404';
  renderer: 'framework' | 'php';
};

export type Route =
  | { kind: 'singular'; status: 200; template: Template; content: Content }
  | { kind: 'archive' | 'search'; status: 200; template: Template; items: Content[] }
  | { kind: 'redirect'; status: 301 | 302; location: string }
  | { kind: 'missing'; status: 404; template: Template };

export type Identity =
  | { kind: 'anonymous' }
  | { kind: 'wordpress'; userId: number };

export type PreviewRequest = {
  parentId: number;
  version: { kind: 'draft' } | { kind: 'autosave'; revisionId: number };
};

export type Preview =
  | { outcome: 'ok'; content: Content; version: PreviewRequest['version'] }
  | { outcome: 'denied' | 'unavailable' };

export type RuntimeCapabilities = {
  mode: 'theme' | 'headless';
  provider: 'rest';
  authenticatedPreview: boolean;
  phpFallback: boolean;
  acf: boolean;
};

export interface DataProvider<PreviewContext> {
  resolve(url: URL): Promise<Route>;
  identity(context: PreviewContext): Promise<Identity>;
  preview(request: PreviewRequest, context: PreviewContext): Promise<Preview>;
  capabilities(): Promise<RuntimeCapabilities>;
}

export interface FrameworkAdapter<Output> {
  render(route: Extract<Route, { template: Template }>): Promise<Output>;
}
