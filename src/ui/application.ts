import { createMapNavigation } from './map-navigation';
import { createBranchOverlay } from './branch-overlay';
import { createWorkspaces } from './workspaces';
import type { Complex, EvidenceFlag, EvidenceSource, OrbitResult } from '../domain';
import { DYNAMICS_PORTRAIT_SIZE, type DynamicsPortrait } from '../domain/dynamics-portrait';
import type {
  ChildComponentMessage,
  ChildRotation,
  FrameMessage,
  InspectionResult,
  MainToWorkerMessage,
  WorkerToMainMessage,
} from '../worker/protocol';
import {
  complexToPixel,
  panViewport,
  pixelToComplex,
  zoomViewportAt,
  zoomViewportToRect,
} from '../domain/viewport';
import coreUrl from '../../catalog/core.v1.bin?url';
import coreManifest from '../../catalog/core.v1.json';
import {
  CATALOG,
  COMPONENT_CATALOG,
  catalogNames,
  type CatalogComponent,
} from '../catalog/components';
import { mergeCatalog } from '../catalog/core';
import { catalogGroups, zoomSpanFor, zoomSpanForSize } from '../catalog/navigation';
import { createNestingLookup } from '../catalog/nesting';
import { createCatalogIndex } from '../catalog/viewport-index';
import { loadCatalogCore } from './catalog-core-client';
import { createCatalogPanel, type CatalogCoreState } from './catalog-panel';
import { angledAddressChain } from './angled-address';
import { referencesLine } from './references';
import { button, element, replaceChildren } from './dom';
import { setIcon } from './icons';
import { type PlannedMarker, planMarkers, MARKER_HIT_REM, COMPACT_HIT_REM } from './marker-density';
import { createNestingTrail } from './nesting-trail';
import { createSemanticLegend } from './semantic-legend';
import {
  addressBarSearch,
  isEncodableShareState,
  issuesNotice,
  resolveStartupState,
  shareLink,
} from './share-link';
import { encodeShareState } from './share-state';
import type { ShareSelection, ShareState } from './share-state';
import {
  DEFAULT_VIEWPORT,
  formatCoordinate,
  formatCoordinateForViewport,
  formatMagnification,
  getQualityProfile,
  isDefaultViewport,
  MAX_SCALE,
  MIN_SCALE,
  QUALITY_PROFILES,
  SEMANTIC_VIEWS,
  describePeriodPolicy,
  type QualityProfile,
  type QualityProfileId,
  type SemanticView,
  type Viewport,
  ZOOM_FACTOR,
} from './view-state';
import { RendererWorkerClient } from './renderer-worker-client';
import {
  createRenderTraceRing,
  expectedWorkerCount,
  frameDelivery,
  viewKeyHash,
  type RenderTrace,
} from './worker-timing-marks';

interface ApplicationState {
  viewport: Viewport;
  semanticView: SemanticView;
  /** Period isolated from the legend (MI-UX-018): a palette input, never in the cache key. */
  isolatedPeriod?: number | undefined;
  /** Period outlined by a legend preview (hover or focus): a palette input too. */
  outlinedPeriod?: number | undefined;
  catalogVisible: boolean;
  requestId: number;
  activeRequestId: number;
  /** Viewport the active render request was made for. */
  activeRequestViewport?: Viewport | undefined;
  /** Viewport of the frame on screen: the overlay is planned from it, not from the target. */
  presentedViewport?: Viewport | undefined;
  activeInspectionRequestId: number;
  /** The component lens's pending child request (locate-child), or 0. */
  activeChildRequestId: number;
  frameStage: 'none' | 'coarse' | 'stable';
  dragging: boolean;
  interactionMode: InteractionMode;
  qualityProfile: QualityProfileId;
  selectedPoint?: Complex;
  selectedCatalogId?: string;
  /** A link's generated entry (period 5 to 12) awaiting the catalog core (ADR 0014). */
  pendingCatalogId?: string;
  requestStartedAtMs: number;
}

interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

type InteractionMode = 'pan' | 'region' | 'line';
const RENDER_DELAY_MS = 65;
/** Quiet time after a settled view before the address bar records it (ADR 0009). */
const URL_WRITE_DELAY_MS = 500;
const LABEL_MAGNIFICATION_THRESHOLD = 2;
const MIN_REGION_SIZE_PX = 12;
const SVG_NS = 'http://www.w3.org/2000/svg';

const svgElement = (name: string, attributes: Record<string, string>): SVGElement => {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
};
/** Marker outlines in a 24-unit box: a triangle for period 3, a diamond for period 4. */
const MARKER_POLYGONS: Readonly<Record<number, string>> = Object.freeze({
  3: '12,4 20.5,19 3.5,19',
  4: '12,2.5 21.5,12 12,21.5 2.5,12',
});
const ZOOM_LIMIT_MESSAGE =
  'Reached the current reliable zoom limit for this renderer and numerical budget.';

declare global {
  interface Window {
    __MI_PHASE1_TEST__?: {
      failRenderer(): void;
    };
    /**
     * Opt-in (?perf=1) render-trace diagnostic boundary, performance plan §8.
     * Absent unless requested; exposes the bounded ring's snapshot, the most
     * recently completed trace and the live viewport for the evidence
     * harnesses.
     */
    __miRenderTrace?: {
      readonly snapshot: () => readonly RenderTrace[];
      readonly viewport: () => Viewport;
      lastTrace: RenderTrace | undefined;
    };
  }
}

export function mountApplication(host: HTMLElement): () => void {
  performance.mark('mi:app-mount');
  // The starting view (ADR 0009): a v1 share link, else the benchmark
  // harness's opt-in parameters (plan §8/§9), else the defaults. `perf=1`
  // enables the render-trace hook in every case.
  const startup = resolveStartupState(window.location.search);
  let perfHook: NonNullable<Window['__miRenderTrace']> | undefined;
  const renderTraces = createRenderTraceRing({
    ...(startup.perfEnabled
      ? {
          onTraceCompleted: (trace: RenderTrace) => {
            if (perfHook !== undefined) perfHook.lastTrace = trace;
          },
        }
      : {}),
  });
  const longTaskObserver = PerformanceObserver.supportedEntryTypes.includes('longtask')
    ? new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          renderTraces.noteMainThreadLongTask(entry.duration);
          performance.mark('mi:long-task', {
            detail: { startTime: entry.startTime, duration: entry.duration },
          });
        }
      })
    : undefined;
  longTaskObserver?.observe({ type: 'longtask', buffered: true });
  const state: ApplicationState = {
    viewport: { ...startup.viewport },
    semanticView: startup.semanticView,
    catalogVisible: true,
    requestId: 0,
    activeRequestId: 0,
    activeInspectionRequestId: 0,
    activeChildRequestId: 0,
    frameStage: 'none',
    dragging: false,
    interactionMode: 'pan',
    qualityProfile: startup.qualityProfile,
    requestStartedAtMs: 0,
  };
  if (startup.perfEnabled) {
    perfHook = {
      snapshot: () => renderTraces.snapshot(),
      viewport: () => ({ ...state.viewport }),
      lastTrace: undefined,
    };
    window.__miRenderTrace = perfHook;
  }

  const renderCanvas = element('canvas', {
    className: 'explorer__canvas',
    attributes: {
      'aria-label':
        'Interactive Mandelbrot set. Use arrow keys to pan, plus and minus to zoom, and Enter to inspect the center.',
      'aria-describedby': 'explorer-interaction-hint selected-point-status',
      tabindex: '0',
    },
  });
  const presentationCanvas = element('canvas', {
    className: 'explorer__presentation',
    attributes: { 'aria-hidden': 'true' },
  });
  const possibleCanvasContext = renderCanvas.getContext('2d', {
    alpha: false,
    desynchronized: true,
  });
  const possiblePresentationContext = presentationCanvas.getContext('2d', {
    alpha: false,
  });
  if (!possibleCanvasContext || !possiblePresentationContext) {
    throw new Error('This browser does not support the 2D canvas renderer.');
  }
  const canvasContext = possibleCanvasContext;
  const presentationContext = possiblePresentationContext;

  const statusText = element('span', { text: 'Preparing first view…' });
  const status = element('div', {
    className: 'status status--working',
    attributes: {
      role: 'status',
      'aria-label': 'Render status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    },
  });
  const retryRendererButton = button('Retry renderer', {
    className: 'status__retry',
  });
  retryRendererButton.hidden = true;
  status.append(
    element('span', {
      className: 'status__indicator',
      attributes: { 'aria-hidden': 'true' },
    }),
    statusText,
    retryRendererButton,
  );

  const magnification = element('output', {
    className: 'coordinates__magnification',
    text: formatMagnification(state.viewport.spanY),
    attributes: { 'aria-label': 'Magnification' },
  });
  const centerCoordinates = element('span', {
    className: 'coordinates__center',
  });
  const coordinateReadout = element('div', {
    className: 'coordinates',
    attributes: { 'aria-label': 'Current view' },
  });
  coordinateReadout.append(magnification, centerCoordinates);

  const semanticSelect = element('select', {
    className: 'select',
    attributes: {
      id: 'semantic-view',
      'aria-describedby': 'semantic-view-description',
    },
  });
  for (const view of SEMANTIC_VIEWS) {
    semanticSelect.append(element('option', { text: view.label, attributes: { value: view.id } }));
  }
  semanticSelect.value = state.semanticView;
  const semanticDescription = element('p', {
    className: 'control-description',
    text: semanticViewDescription(state.semanticView),
    attributes: { id: 'semantic-view-description' },
  });
  const qualitySelect = element('select', {
    className: 'select select--compact',
    attributes: {
      id: 'render-quality',
      'aria-describedby': 'render-quality-description',
    },
  });
  for (const profile of QUALITY_PROFILES) {
    qualitySelect.append(
      element('option', { text: profile.label, attributes: { value: profile.id } }),
    );
  }
  qualitySelect.value = state.qualityProfile;
  const qualityDescription = element('p', {
    className: 'control-description',
    text: currentQualityProfile().description,
    attributes: { id: 'render-quality-description' },
  });

  const catalogToggle = button('Catalog', {
    className: 'toggle-button',
    title: 'Show or hide the catalog markers on the image',
    pressed: state.catalogVisible,
  });
  const catalogStatus = element('span', {
    className: 'toggle-button__state',
    text: 'Shown',
  });
  catalogToggle.append(catalogStatus);

  const resetButton = button('', {
    className: 'icon-button',
    title: 'Restore the full-set view (0)',
  });
  setIcon(resetButton, 'reset', 'Reset');
  const copyLinkButton = button('', {
    className: 'icon-button',
    title: 'Copy a link to this view',
  });
  setIcon(copyLinkButton, 'link', 'Copy link');
  copyLinkButton.setAttribute('aria-label', 'Copy link to this view');
  const zoomOutButton = button('', {
    className: 'icon-button icon-button--compact',
    title: 'Zoom out (−)',
  });
  setIcon(zoomOutButton, 'zoomOut');
  zoomOutButton.setAttribute('aria-label', 'Zoom out');
  const zoomInButton = button('', {
    className: 'icon-button icon-button--compact',
    title: 'Zoom in (+)',
  });
  setIcon(zoomInButton, 'zoomIn');
  zoomInButton.setAttribute('aria-label', 'Zoom in');
  const panToolButton = button('', {
    className: 'tool-button',
    title: 'Drag to pan',
    pressed: true,
  });
  setIcon(panToolButton, 'pan', 'Pan');
  const regionToolButton = button('', {
    className: 'tool-button',
    title: 'Drag a box to zoom into an area',
    pressed: false,
  });
  setIcon(regionToolButton, 'region', 'Zoom area');

  const feedback = element('div', {
    className: 'feedback',
    attributes: {
      role: 'status',
      'aria-label': 'Interaction feedback',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    },
  });
  // Always in the document so that filling it is announced; empty, it takes
  // no space (styles.css `.link-notice:empty`).
  const linkNotice = element('div', {
    className: 'link-notice',
    attributes: {
      role: 'status',
      'aria-label': 'Link notice',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    },
  });

  const guidance = createGuidance(() => {
    const notice = linkNotice.querySelector('button');
    (notice ?? renderCanvas).focus({ preventScroll: true });
  });
  const inspector = createInspector((rotation, period) => locateChild(rotation, period));
  const legend = createSemanticLegend();
  legend.update(state.semanticView);
  const catalogPanel = createCatalogPanel({
    groups: catalogGroups(COMPONENT_CATALOG),
    onActivate: (component) => {
      activateCatalogEntry(component);
    },
    onShowView: () => navigation.showView(),
  });
  const catalogOverlay = element('div', {
    className: 'catalog-overlay',
    attributes: {
      role: 'group',
      'aria-label': 'Named Mandelbrot components',
    },
  });
  const zoomSelection = element('div', {
    className: 'zoom-selection',
    attributes: { 'aria-hidden': 'true' },
  });
  const selectedPointMarker = element('div', {
    className: 'selected-point-marker',
    attributes: { 'aria-hidden': 'true' },
  });
  selectedPointMarker.hidden = true;
  const selectedPointStatus = element('p', {
    className: 'visually-hidden',
    text: 'No point selected.',
    attributes: {
      id: 'selected-point-status',
      'aria-live': 'polite',
    },
  });

  const header = createHeader(guidance.show);
  const controls = element('section', {
    className: 'controls',
    attributes: {
      'aria-label': 'Explorer controls',
    },
  });
  const viewControl = element('div', { className: 'field' });
  viewControl.append(
    element('label', {
      className: 'field__label',
      text: 'Interior view',
      attributes: { for: 'semantic-view' },
    }),
    semanticSelect,
    semanticDescription,
  );
  const qualityControl = element('div', { className: 'field field--quality' });
  qualityControl.append(
    element('label', {
      className: 'field__label',
      text: 'Quality',
      attributes: { for: 'render-quality' },
    }),
    qualitySelect,
    qualityDescription,
  );
  const controlFields = element('div', { className: 'controls__fields' });
  controlFields.append(viewControl, qualityControl);
  const controlActions = element('div', { className: 'controls__actions' });
  const pointerToolGroup = element('div', {
    className: 'button-group tool-group',
    attributes: { role: 'group', 'aria-label': 'Pointer tool' },
  });
  pointerToolGroup.append(panToolButton, regionToolButton);
  const zoomGroup = element('div', {
    className: 'button-group',
    attributes: { role: 'group', 'aria-label': 'Zoom controls' },
  });
  zoomGroup.append(zoomOutButton, zoomInButton);
  controlActions.append(pointerToolGroup, catalogToggle, zoomGroup, resetButton, copyLinkButton);
  controls.append(controlFields, controlActions);

  const canvasShell = element('section', {
    className: 'explorer explorer--catalog-visible',
    attributes: {
      id: 'explorer',
      'aria-labelledby': 'explorer-heading',
      'data-render-stage': 'none',
    },
  });
  const explorerHeading = element('h2', {
    className: 'visually-hidden',
    text: 'Mandelbrot explorer',
    attributes: { id: 'explorer-heading' },
  });
  // Says why the image is dimmed while a legend isolation is on, and ends it.
  const isolationChipText = element('span', { className: 'isolation-chip__text' });
  const showAllButton = button('Show all', { className: 'isolation-chip__action' });
  const isolationChip = element('div', { className: 'isolation-chip' });
  isolationChip.append(
    isolationChipText,
    element('span', { text: '·', attributes: { 'aria-hidden': 'true' } }),
    showAllButton,
  );
  isolationChip.hidden = true;
  showAllButton.addEventListener('click', () => legend.restore());

  /** Shows the chip for the isolation of the frame on screen, or hides it. */
  function showIsolationChip(period: number | undefined): void {
    isolationChip.hidden = period === undefined;
    if (period !== undefined) isolationChipText.textContent = `Showing period ${period} only`;
  }

  const canvasStack = element('div', { className: 'explorer__stack' });
  const interactionHint = element('p', {
    className: 'explorer__hint',
    text: 'Drag to pan · Shift-drag to zoom area · click to inspect',
    attributes: { id: 'explorer-interaction-hint' },
  });
  // Its steps zoom out to an ancestor, like choosing it in the catalog panel.
  const nestingTrail = createNestingTrail((component) => activateCatalogEntry(component));
  // The image's top-left corner: where the view sits, then why it is dimmed.
  const canvasCorner = element('div', { className: 'explorer__corner' });
  canvasCorner.append(nestingTrail.element, isolationChip);
  // Never shown: it carries the marker label's font and padding for measuring (labelWidthPx).
  const labelProbe = element('span', {
    className: 'catalog-marker__label',
    attributes: { 'aria-hidden': 'true' },
  });
  labelProbe.style.display = 'none';
  canvasStack.append(
    canvasCorner,
    presentationCanvas,
    renderCanvas,
    catalogOverlay,
    labelProbe,
    selectedPointMarker,
    zoomSelection,
    interactionHint,
    selectedPointStatus,
    feedback,
  );
  const explorerFooter = element('footer', { className: 'explorer__footer' });
  const revision = element('span', {
    className: 'build-revision',
    text: __MI_COMMIT_SHA__,
    attributes: { 'aria-label': 'Build revision' },
  });
  explorerFooter.append(status, coordinateReadout, revision);
  canvasShell.append(explorerHeading, canvasStack, explorerFooter);

  const sidePanel = element('aside', {
    className: 'side-panel',
    attributes: { 'aria-label': 'Interpretation' },
  });

  const workspace = element('main', { className: 'workspace' });
  const primary = element('div', { className: 'primary' });
  const study = createWorkspaces(workspace, {
    inspect: inspectPoint,
    showFigure: (kind) => {
      const figure = inspector.element.querySelector<HTMLElement>(
        kind === 'cycle' ? '.portrait' : '.lens',
      );
      if (figure) navigation.jump(figure);
    },
    focusMap: () => navigation.map(),
    fitPins: ([a, b]) => {
      const size = dimensions();
      const extent = Math.max(
        Math.abs(a.im - b.im),
        (Math.abs(a.re - b.re) * size.height) / size.width,
      );
      const spanY = Math.min(MAX_SCALE, Math.max(MIN_SCALE, extent * 1.6 || state.viewport.spanY));
      cancelPointerSession(false);
      remember();
      clearPresentationPreview();
      state.viewport = { center: { re: (a.re + b.re) / 2, im: (a.im + b.im) / 2 }, spanY };
      updateCoordinateReadout();
      scheduleRender(true);
      navigation.map();
      if (spanY < extent)
        showFeedback(
          'At the widest zoom these points are too far apart. Use Point options to move one.',
        );
    },
    visit: (entry) => {
      activateCatalogEntry(entry, true);
      navigation.map();
    },
    profile: currentQualityProfile,
    feedback: showFeedback,
    drawing: () => state.interactionMode === 'line',
    drawMode: (active) => {
      if (!active && pointerSession?.kind === 'line') cancelPointerSession(false);
      if (active) canvasStack.scrollIntoView({ block: 'center' });
      if (active || state.interactionMode === 'line') setInteractionMode(active ? 'line' : 'pan');
    },
    redraw: () => study.layout(state.viewport, dimensions()),
    placementChanged: () => updateInteractionHint(state.interactionMode),
    overview: () => {
      resetView();
      if (state.semanticView !== 'stability') {
        semanticSelect.value = 'stability';
        semanticSelect.dispatchEvent(new Event('change'));
      }
    },
    changed: scheduleUrlWrite,
    navigate: () => {
      sidePanel.scrollTop = 0;
      primary.scrollTop = 0;
    },
    refresh: () => {
      updateInteractionHint(state.interactionMode);
      updateSelectedPointMarker();
      updateCatalogOverlay();
      scheduleUrlWrite();
    },
  });
  const branches = createBranchOverlay(() => branches.layout(state.viewport, dimensions()));
  canvasStack.insertBefore(branches.canvas, catalogOverlay);
  header.insertBefore(study.nav, header.lastElementChild);
  canvasStack.insertBefore(study.overlay, selectedPointMarker);
  sidePanel.append(
    guidance.element,
    study.guide,
    study.table,
    branches.controls,
    inspector.element,
    legend.element,
    catalogPanel.element,
  );
  primary.append(linkNotice, study.heading, controls, canvasShell, study.strip, study.below);

  const navigation = createMapNavigation({
    side: sidePanel,
    canvas: renderCanvas,
    inspector: inspector.element,
    legend: legend.element,
    find: catalogPanel.findInput,
    restore: ({ viewport, selection }) => {
      cancelPointerSession(false);
      setInteractionMode('pan');
      clearPresentationPreview();
      state.viewport = viewport;
      clearSelection();
      const restored = restoreSelection(selection);
      updateCatalogOverlay();
      updateCoordinateReadout();
      scheduleRender(true);
      showFeedback(
        restored
          ? 'Previous map view restored.'
          : 'Previous view restored. The selected catalog component is unavailable.',
      );
    },
  });
  const sideStack = element('div', { className: 'side-stack' });
  sideStack.append(navigation.bar, sidePanel);
  workspace.append(primary, sideStack);
  function remember(viewport = state.viewport, wheel = false) {
    navigation.remember({ viewport, selection: currentSelection() }, wheel);
  }
  primary.addEventListener('pointerdown', guidance.hide);
  navigation.bar.addEventListener('pointerdown', guidance.hide);
  sidePanel.addEventListener('click', (event) => {
    if (
      event.target instanceof Element &&
      !guidance.element.contains(event.target) &&
      event.target.closest('button')
    )
      guidance.hide();
  });
  study.nav.addEventListener('click', guidance.hide);
  replaceChildren(host, [header, workspace]);
  updateCoordinateReadout();

  let renderTimer: ReturnType<typeof setTimeout> | undefined;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let pointerSession:
    | {
        readonly pointerId: number;
        readonly kind: InteractionMode;
        readonly origin: CanvasPoint;
        latest: CanvasPoint;
        readonly viewport: Viewport;
        feedbackMarked: boolean;
        readonly catalogInspect?: CatalogComponent;
      }
    | undefined;

  function currentQualityProfile(): QualityProfile {
    return getQualityProfile(state.qualityProfile);
  }

  function showFeedback(message: string): void {
    feedback.textContent = message;
    feedback.classList.add('feedback--visible');
    if (feedbackTimer !== undefined) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      feedback.classList.remove('feedback--visible');
    }, 2600);
  }

  function showLinkNotice(message: string): void {
    const dismiss = button('Dismiss', { className: 'link-notice__dismiss' });
    dismiss.setAttribute('aria-label', 'Dismiss link notice');
    dismiss.addEventListener('click', () => {
      linkNotice.replaceChildren();
      renderCanvas.focus();
    });
    linkNotice.replaceChildren(
      element('p', { className: 'link-notice__text', text: message }),
      dismiss,
    );
  }

  function currentSelection(): ShareSelection | undefined {
    const catalogId = state.selectedCatalogId ?? state.pendingCatalogId;
    if (catalogId !== undefined) return { kind: 'catalog', id: catalogId };
    return state.selectedPoint === undefined
      ? undefined
      : { kind: 'point', point: state.selectedPoint };
  }

  function currentShareState(): ShareState {
    return {
      viewport: state.viewport,
      semanticView: state.semanticView,
      qualityProfile: state.qualityProfile,
      selection: currentSelection(),
    };
  }

  function replaceAddressBar(): void {
    const shareState = currentShareState();
    // Panning is unbounded: a non-finite view cannot be encoded, so the
    // address keeps its last settled value rather than throwing.
    if (!isEncodableShareState(shareState)) return;
    const search = addressBarSearch(window.location.search, shareState);
    const hash = study.fragment() || (location.hash.startsWith('#study/') ? '' : location.hash);
    if (search === window.location.search && hash === location.hash) return;
    history.replaceState(history.state, '', `${window.location.pathname}${search}${hash}`);
  }

  // The query the page opened with: a refused or adjusted link stays in the
  // address bar until the view differs from it.
  const openedQuery = encodeShareState(startup);

  /**
   * Records the view in the address bar once it has settled (ADR 0009):
   * `replaceState`, so Back still leaves the explorer, and never mid-drag or
   * while a newer render is pending, whose stable frame reschedules this.
   */
  function scheduleUrlWrite(): void {
    if (urlTimer !== undefined) clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      urlTimer = undefined;
      if (pointerSession !== undefined || renderTimer !== undefined) return;
      if (state.frameStage !== 'stable') return;
      // A link that was refused or adjusted stays in the address bar, beside
      // its notice, until the view differs from the one the page opened with.
      if (
        startup.notice !== undefined &&
        isEncodableShareState(currentShareState()) &&
        encodeShareState(currentShareState()) === openedQuery
      ) {
        return;
      }
      replaceAddressBar();
    }, URL_WRITE_DELAY_MS);
  }

  /**
   * Copies the v1 link for the current view. The shared link never carries
   * `perf` or foreign parameters. Without clipboard access (an insecure
   * origin, a denied permission) the address bar is brought up to date
   * instead, so the link is still one step away.
   */
  async function copyShareLink(): Promise<void> {
    const shareState = currentShareState();
    // A non-finite view cannot be encoded: say so instead of throwing.
    if (!isEncodableShareState(shareState)) {
      showFeedback('Could not create a link for this view.');
      return;
    }
    const link =
      shareLink(window.location.origin, window.location.pathname, shareState) + study.fragment();
    try {
      await navigator.clipboard.writeText(link);
      showFeedback('Link to this view copied.');
    } catch {
      replaceAddressBar();
      showFeedback(
        'Could not copy automatically. The address bar now shows the link to this view.',
      );
    }
  }

  /** Applies the link's notice and selection; needs the worker client. */
  function restoreFromLink(): void {
    const notice = startup.notice;
    if (notice !== undefined) {
      // Filled after mount: screen readers announce changes to a live
      // region, not the content it starts with.
      noticeTimer = setTimeout(() => {
        showLinkNotice(notice);
      }, 0);
    }
    restoreSelection(startup.selection);
  }

  function restoreSelection(selection: ShareSelection | undefined) {
    if (selection?.kind === 'point') {
      inspectPoint(selection.point);
    } else if (selection?.kind === 'catalog') {
      const component = lookupCatalog(selection.id);
      // Only a well-formed period 5 to 12 id decodes without an entry (share-state.ts).
      if (component) inspectPoint(component.center, component);
      else if (coreStatus === 'idle' || coreStatus === 'loading')
        state.pendingCatalogId = selection.id;
      else return false;
    }
    return true;
  }

  /** `size` is the render size when the caller already measured it (the pointer-move path). */
  function updateCoordinateReadout(size?: { width: number; height: number }): void {
    magnification.value = formatMagnification(state.viewport.spanY);
    centerCoordinates.textContent = `center ${formatCoordinate(
      state.viewport.center.re,
    )} ${state.viewport.center.im < 0 ? '−' : '+'} ${formatCoordinate(
      Math.abs(state.viewport.center.im),
    )}i`;
    resetButton.disabled = isDefaultViewport(state.viewport);
    zoomInButton.disabled = state.viewport.spanY <= MIN_SCALE;
    zoomOutButton.disabled = state.viewport.spanY >= MAX_SCALE;
    canvasShell.classList.toggle(
      'explorer--expanded-labels',
      DEFAULT_VIEWPORT.spanY / state.viewport.spanY >= LABEL_MAGNIFICATION_THRESHOLD &&
        remPx() <= 22,
    );
    updateSelectedPointMarker(size);
  }

  function formattedSelectedPoint(point: Complex): string {
    const size = dimensions();
    return `${formatCoordinateForViewport(point.re, state.viewport.spanY, size.height)} ${
      point.im < 0 ? '−' : '+'
    } ${formatCoordinateForViewport(Math.abs(point.im), state.viewport.spanY, size.height)}i`;
  }

  function updateSelectedPointMarker(size = dimensions()): void {
    study.layout(state.viewport, size);
    branches.layout(state.viewport, size);
    if (!state.selectedPoint) {
      selectedPointMarker.hidden = true;
      return;
    }
    const point = complexToPixel(state.viewport, size, state.selectedPoint);
    const visible = point.x >= 0 && point.x <= size.width && point.y >= 0 && point.y <= size.height;
    selectedPointMarker.hidden = !visible;
    if (!visible) return;
    selectedPointMarker.style.left = `${(point.x / size.width) * 100}%`;
    selectedPointMarker.style.top = `${(point.y / size.height) * 100}%`;
  }

  function applyPresentationPreview(transform: string, origin = 'center'): void {
    renderCanvas.style.transform = transform;
    renderCanvas.style.transformOrigin = origin;
    catalogOverlay.style.transform = transform;
    catalogOverlay.style.transformOrigin = origin;
  }

  function clearPresentationPreview(): void {
    renderCanvas.style.removeProperty('transform');
    renderCanvas.style.removeProperty('transform-origin');
    catalogOverlay.style.removeProperty('transform');
    catalogOverlay.style.removeProperty('transform-origin');
  }

  function dimensions(rect = canvasStack.getBoundingClientRect()): {
    width: number;
    height: number;
  } {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
    const scale = Math.min(
      pixelRatio,
      currentQualityProfile().maxRenderEdge / Math.max(rect.width, rect.height),
    );
    return {
      width: Math.max(1, Math.round(rect.width * scale)),
      height: Math.max(1, Math.round(rect.height * scale)),
    };
  }

  function scheduleRender(immediate = false): void {
    if (renderTimer !== undefined) clearTimeout(renderTimer);
    if (state.activeRequestId > 0 && state.frameStage !== 'stable') {
      renderTraces.requestCancellation(state.activeRequestId, performance.now());
      performance.mark('mi:cancellation-requested', {
        detail: { requestId: state.activeRequestId },
      });
      workerClient.post({
        type: 'cancel',
        requestId: state.activeRequestId,
      } satisfies MainToWorkerMessage);
    }
    status.className = 'status status--working';
    statusText.textContent = 'Rendering preview…';
    renderTimer = setTimeout(requestRender, immediate ? 0 : RENDER_DELAY_MS);
  }

  function requestSemanticView(): void {
    if (renderTimer !== undefined) clearTimeout(renderTimer);
    status.className = 'status status--working';
    statusText.textContent = 'Applying interior view…';
    requestRender();
  }

  function requestRender(): void {
    renderTimer = undefined;
    const size = dimensions();
    state.requestId += 1;
    state.activeRequestId = state.requestId;
    state.activeRequestViewport = state.viewport;
    state.frameStage = 'none';
    canvasShell.dataset['renderStage'] = 'requested';
    canvasShell.dataset['renderRequestId'] = String(state.activeRequestId);
    const quality = currentQualityProfile();
    state.requestStartedAtMs = performance.now();
    performance.mark('mi:render-request', {
      detail: { requestId: state.activeRequestId },
    });
    workerClient.post({
      type: 'render',
      requestId: state.activeRequestId,
      viewport: state.viewport,
      size,
      semanticView: state.semanticView,
      quality: quality.quality,
      ...(state.semanticView === 'period' && state.isolatedPeriod !== undefined
        ? { isolatedPeriod: state.isolatedPeriod }
        : {}),
      ...(state.semanticView === 'period' && state.outlinedPeriod !== undefined
        ? { outlinedPeriod: state.outlinedPeriod }
        : {}),
    } satisfies MainToWorkerMessage);
    renderTraces.beginRequest({
      requestId: state.activeRequestId,
      viewKeyHash: viewKeyHash(state.viewport, state.semanticView, quality.quality),
      width: size.width,
      height: size.height,
      profile: quality.id,
      backend: 'cpu',
      workerCount: expectedWorkerCount(
        typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency,
      ),
    });
  }

  /** Writes the render status only when it changes, so a recolor is not re-announced. */
  function showRenderStatus(text: string): void {
    if (statusText.textContent !== text) statusText.textContent = text;
  }

  function presentFrame(frame: FrameMessage): void {
    if (frame.requestId !== state.activeRequestId) return;
    state.presentedViewport = state.activeRequestViewport;

    const pixels = new ImageData(frame.rgba, frame.width, frame.height);
    renderCanvas.width = frame.width;
    renderCanvas.height = frame.height;
    canvasContext.imageSmoothingEnabled = false;
    canvasContext.putImageData(pixels, 0, 0);
    state.frameStage = frame.stage;
    canvasShell.toggleAttribute('data-isolated-period', frame.isolatedPeriod !== undefined);
    if (frame.isolatedPeriod !== undefined) {
      canvasShell.dataset['isolatedPeriod'] = String(frame.isolatedPeriod);
    }
    canvasShell.toggleAttribute('data-outlined-period', frame.outlinedPeriod !== undefined);
    if (frame.outlinedPeriod !== undefined) {
      canvasShell.dataset['outlinedPeriod'] = String(frame.outlinedPeriod);
    }
    showIsolationChip(frame.isolatedPeriod);
    canvasShell.dataset['renderStage'] = frame.stage;
    canvasShell.dataset['renderRequestId'] = String(frame.requestId);
    retryRendererButton.hidden = true;
    if (frame.stage === 'coarse') clearPresentationPreview();
    updateCatalogOverlay();
    updateSelectedPointMarker();
    requestAnimationFrame(() => {
      performance.mark(`mi:${frame.stage}-presented`, {
        detail: { requestId: frame.requestId },
      });
      renderTraces.recordFrame(
        frame,
        frameDelivery(frame, performance.now() - state.requestStartedAtMs),
      );
    });

    if (frame.stage === 'coarse') {
      showRenderStatus(`Refining view · ${Math.round(frame.progress * 100)}%`);
    } else {
      requestCatalogCore();
      status.className = 'status status--ready';
      showRenderStatus('Stable frame');
      presentationCanvas.width = frame.width;
      presentationCanvas.height = frame.height;
      presentationContext.drawImage(renderCanvas, 0, 0);
      scheduleUrlWrite();
    }
    // Last, because the legend can synchronously start an isolation recolor
    // (a new request), which must not find this frame's dataset written over
    // its own. The period key ranks this frame (coarse and stable can
    // differ); show the mapping of the raster on screen, never a stale one.
    if (state.semanticView === 'period') legend.update('period', frame.periodKey, frame.stage);
  }

  function zoom(
    direction: 'in' | 'out',
    anchor: CanvasPoint = { x: 0.5, y: 0.5 },
    wheel = false,
  ): void {
    const factor = direction === 'in' ? 1 / ZOOM_FACTOR : ZOOM_FACTOR;
    const requestedScale = state.viewport.spanY * factor;
    const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, requestedScale));
    if (nextScale === state.viewport.spanY) {
      showFeedback(
        direction === 'in' ? ZOOM_LIMIT_MESSAGE : 'Already showing the complete Mandelbrot set.',
      );
      canvasShell.classList.remove('explorer--bounded');
      requestAnimationFrame(() => canvasShell.classList.add('explorer--bounded'));
      return;
    }
    if (pointerSession?.kind === 'line') cancelPointerSession(false);
    remember(state.viewport, wheel);
    const size = dimensions();
    applyPresentationPreview(
      `scale(${state.viewport.spanY / nextScale})`,
      `${anchor.x * 100}% ${anchor.y * 100}%`,
    );
    performance.mark('mi:interaction-feedback');
    state.viewport = zoomViewportAt(
      state.viewport,
      size,
      anchor.x * size.width,
      anchor.y * size.height,
      nextScale / state.viewport.spanY,
    );
    updateCoordinateReadout();
    scheduleRender();
  }

  function clearSelection() {
    delete state.selectedPoint;
    delete state.selectedCatalogId;
    delete state.pendingCatalogId;
    // A reply for the point just cleared must not re-select it (ids start at 1).
    state.activeInspectionRequestId = 0;
    state.activeChildRequestId = 0;
    inspector.clear();
    study.select();
    branches.select();
    workspace.classList.remove('has-point');
    selectedPointStatus.textContent = 'No point selected.';
  }

  function resetView(): void {
    // A pan or area selection still in progress would otherwise resume from its saved view.
    cancelPointerSession(false);
    if (state.interactionMode === 'line') setInteractionMode('pan');
    if (!isDefaultViewport(state.viewport) || state.selectedPoint) remember();
    state.viewport = {
      center: { ...DEFAULT_VIEWPORT.center },
      spanY: DEFAULT_VIEWPORT.spanY,
    };
    clearSelection();
    clearPresentationPreview();
    updateCatalogOverlay();
    updateCoordinateReadout();
    showFeedback('Full-set view restored.');
    scheduleRender(true);
  }

  function canvasPoint(
    event: PointerEvent | WheelEvent,
    rect = canvasStack.getBoundingClientRect(),
  ): CanvasPoint {
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function startPointerSession(event: PointerEvent, catalogInspect?: CatalogComponent): void {
    if (event.button !== 0 || !event.isPrimary) return;
    renderCanvas.setPointerCapture(event.pointerId);
    state.dragging = false;
    const origin = canvasPoint(event);
    pointerSession = {
      pointerId: event.pointerId,
      kind: event.shiftKey ? 'region' : state.interactionMode,
      origin,
      latest: origin,
      viewport: state.viewport,
      feedbackMarked: false,
      ...(catalogInspect === undefined ? {} : { catalogInspect }),
    };
    if (pointerSession.kind === 'pan') {
      renderCanvas.classList.add('explorer__canvas--grabbing');
    } else {
      canvasShell.classList.add('explorer--selecting');
      zoomSelection.classList.toggle('zoom-selection--line', pointerSession.kind === 'line');
      updateZoomSelection(origin, origin);
    }
  }

  function cancelPointerSession(announce: boolean): void {
    const session = pointerSession;
    if (!session) return;
    if (session.kind === 'line') setInteractionMode('pan');
    if (session.kind === 'pan') {
      state.viewport = session.viewport;
      updateCoordinateReadout();
    }
    if (renderCanvas.hasPointerCapture(session.pointerId)) {
      renderCanvas.releasePointerCapture(session.pointerId);
    }
    pointerSession = undefined;
    state.dragging = false;
    clearPresentationPreview();
    renderCanvas.classList.remove('explorer__canvas--grabbing');
    canvasShell.classList.remove('explorer--selecting');
    zoomSelection.classList.remove('zoom-selection--line');
    zoomSelection.removeAttribute('style');
    if (announce) {
      showFeedback(session.kind === 'pan' ? 'Pan cancelled.' : 'Selection cancelled.');
    }
  }

  function updateZoomSelection(origin: CanvasPoint, latest: CanvasPoint): void {
    const left = Math.min(origin.x, latest.x) * 100;
    const top = Math.min(origin.y, latest.y) * 100;
    zoomSelection.style.left = `${left}%`;
    zoomSelection.style.top = `${top}%`;
    zoomSelection.style.width = `${Math.abs(latest.x - origin.x) * 100}%`;
    zoomSelection.style.height = `${Math.abs(latest.y - origin.y) * 100}%`;
  }

  function inspectAt(point: CanvasPoint): void {
    const size = dimensions();
    const complexPoint = pixelToComplex(
      state.viewport,
      size,
      point.x * size.width,
      point.y * size.height,
    );
    study.handles.place(complexPoint);
    inspectPoint(complexPoint);
  }

  function inspectPoint(complexPoint: Complex, component?: CatalogComponent): void {
    state.selectedPoint = complexPoint;
    delete state.pendingCatalogId;
    if (component) {
      state.selectedCatalogId = component.id;
    } else {
      delete state.selectedCatalogId;
    }
    const coordinate = formattedSelectedPoint(complexPoint);
    inspector.loading(coordinate, component);
    study.select(complexPoint);
    branches.select(component);
    workspace.classList.add('has-point');
    selectedPointStatus.textContent = `Selected point c = ${coordinate}. Computing evidence.`;
    state.requestId += 1;
    state.activeInspectionRequestId = state.requestId;
    // A new selection supersedes a child the lens was still locating.
    state.activeChildRequestId = 0;
    workerClient.post({
      type: 'inspect',
      requestId: state.activeInspectionRequestId,
      point: complexPoint,
      quality: currentQualityProfile().quality,
      portrait: true,
    } satisfies MainToWorkerMessage);
    updateCatalogOverlay();
    updateSelectedPointMarker();
    scheduleUrlWrite();
  }

  /** The component lens's p/q tick: asks the worker for that child of the inspected component. */
  function locateChild(rotation: ChildRotation, period: number): void {
    const point = state.selectedPoint;
    if (point === undefined) return;
    state.requestId += 1;
    state.activeChildRequestId = state.requestId;
    showFeedback(`Locating the ${rotation.numerator}/${rotation.denominator} child…`);
    workerClient.post({
      type: 'locate-child',
      requestId: state.activeChildRequestId,
      point,
      period,
      rotation,
    } satisfies MainToWorkerMessage);
  }

  /** Zooms to a located child and selects its centre, naming it when the catalog has it. */
  function showChild(message: ChildComponentMessage): void {
    state.activeChildRequestId = 0;
    const angle = `${message.rotation.numerator}/${message.rotation.denominator}`;
    const { location } = message;
    if (!location.found) {
      showFeedback(`Could not locate the ${angle} child: ${location.reason}.`);
      return;
    }
    const { child } = location;
    const listed = catalogIndex.entries.find(
      ({ component }) =>
        component.period === child.period &&
        Math.hypot(component.center.re - child.center.re, component.center.im - child.center.im) <=
          1e-6 * child.size,
    )?.component;
    if (listed !== undefined) {
      activateCatalogEntry(listed);
      return;
    }
    cancelPointerSession(false);
    remember();
    clearPresentationPreview();
    state.viewport = { center: { ...child.center }, spanY: zoomSpanForSize(child.size) };
    updateCoordinateReadout();
    inspectPoint(child.center);
    showFeedback(`Zoomed to the ${angle} child, period ${child.period}.`);
    scheduleRender(true);
  }

  /** Zooms to a catalog entry and selects it: the catalog panel's action (MI-UX-020). */
  function activateCatalogEntry(component: CatalogComponent, fromGuide = false): void {
    cancelPointerSession(false);
    remember();
    clearPresentationPreview();
    state.viewport = {
      center: { ...component.center },
      spanY: fromGuide && component.period === 1 ? 1.6 : zoomSpanFor(component),
    };
    updateCoordinateReadout();
    inspectPoint(component.center, component);
    showFeedback(`Zoomed to ${component.label}.`);
    if (!fromGuide) catalogPanel.confirm(component);
    scheduleRender(true);
  }

  /** One live button per shown catalog component, keyed by catalog id. */
  const catalogMarkers = new Map<string, HTMLButtonElement>();
  /**
   * The density policy queries the index on every frame (ADR 0012). It holds
   * the curated entries until the core arrives, then all 4,016 (ADR 0014).
   */
  let catalogIndex = createCatalogIndex(COMPONENT_CATALOG);
  let nestingLookup = createNestingLookup(catalogIndex);
  let catalogByName = catalogNames(COMPONENT_CATALOG);
  let coreStatus: 'idle' | CatalogCoreState = 'idle';

  /** The loaded entry with this id or alias. */
  function lookupCatalog(idOrAlias: string | undefined): CatalogComponent | undefined {
    return idOrAlias === undefined ? undefined : catalogByName.get(idOrAlias);
  }

  /** The merged index, names and new panel groups; throws on an inconsistent core. */
  function buildCatalogCore(components: readonly CatalogComponent[]) {
    const merged = mergeCatalog(COMPONENT_CATALOG, components);
    return {
      index: createCatalogIndex(merged),
      names: catalogNames(merged),
      groups: catalogGroups(merged).filter((group) => group.period > CATALOG.maxPeriod),
    };
  }

  /**
   * Hands the core over once the worker has verified it: the index, the
   * panel's periods 5 to 12, and a link's pending selection (ADR 0014).
   */
  function adoptCatalogCore(components: readonly CatalogComponent[]): void {
    // Build everything first: a throw here leaves the state untouched and is a failed load.
    let built: ReturnType<typeof buildCatalogCore>;
    try {
      built = buildCatalogCore(components);
    } catch (error) {
      onCatalogCoreFailure(error);
      return;
    }
    const { index, names, groups } = built;
    catalogIndex = index;
    nestingLookup = createNestingLookup(index);
    catalogByName = names;
    catalogPanel.addGroups(groups);
    coreStatus = 'ready';
    catalogPanel.setCoreState(coreStatus);
    branches.load(components);
    const pending = state.pendingCatalogId;
    delete state.pendingCatalogId;
    const component = lookupCatalog(pending);
    if (component) inspectPoint(component.center, component);
    else if (pending !== undefined) showLinkNotice(issuesNotice(['selection']));
    updateCatalogOverlay();
  }

  function onCatalogCoreFailure(reason: unknown): void {
    console.error('catalog core:', reason);
    coreStatus = 'failed';
    catalogPanel.setCoreState(coreStatus);
    if (state.pendingCatalogId === undefined) return;
    delete state.pendingCatalogId;
    showLinkNotice(
      'This link names a catalog component from periods 5 to 12, which could not be loaded, so nothing is selected.',
    );
  }

  /** Loads periods 5 to 12 off the main thread, after the first stable frame (MI-PERF-003). */
  function requestCatalogCore(): void {
    if (coreStatus !== 'idle') return;
    coreStatus = 'loading';
    loadCatalogCore({ url: coreUrl, manifest: coreManifest })
      .then(adoptCatalogCore, onCatalogCoreFailure)
      // A throw after the hand-over has committed is a bug, not a failed load.
      .catch((error: unknown) => {
        console.error('catalog core hand-over:', error);
      });
  }

  /** "Airplane, period 3"; a generated label already starts with its period. */
  function markerName(component: CatalogComponent): string {
    return component.label.startsWith(`Period ${component.period},`)
      ? component.label
      : `${component.label}, period ${component.period}`;
  }

  /**
   * Outline glyph for a marker, one shape per low period (circle, square, triangle, diamond;
   * circles beyond period 4), drawn twice: a dark halo under a white outline (styles.css).
   */
  function markerGlyph(period: number): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'catalog-marker__dot');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const role of ['halo', 'shape'] as const) {
      const shape = markerShape(period);
      shape.setAttribute('class', `catalog-marker__${role}`);
      svg.append(shape);
    }
    return svg;
  }

  function markerShape(period: number): SVGElement {
    if (period === 2) {
      return svgElement('rect', { x: '5', y: '5', width: '14', height: '14', rx: '2' });
    }
    const polygon = MARKER_POLYGONS[period];
    if (polygon !== undefined) return svgElement('polygon', { points: polygon });
    return svgElement('circle', { cx: '12', cy: '12', r: '7.5' });
  }

  function createCatalogMarker(component: CatalogComponent): HTMLButtonElement {
    const marker = button('', {
      className: `catalog-marker catalog-marker--period-${component.period}`,
      title: markerName(component),
    });
    marker.dataset['catalogId'] = component.id;
    marker.setAttribute('aria-label', `Inspect ${markerName(component)}`);
    marker.append(
      markerGlyph(component.period),
      element('span', {
        className: 'catalog-marker__label',
        text: component.label,
      }),
    );
    marker.addEventListener('pointerdown', (event) => {
      startPointerSession(event, component);
    });
    marker.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      study.handles.place(component.center);
      inspectPoint(component.center, component);
    });
    return marker;
  }

  /** CSS pixels per rem: marker and label sizes are set in rem (styles.css). */
  function remPx(): number {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }

  const labelContext = document.createElement('canvas').getContext('2d');
  const labelWidths = new Map<string, number>();
  let labelFont = '';

  /**
   * The rendered width of a marker label in CSS pixels, padding included,
   * measured in the font the label actually gets (styles.css), so the density
   * policy's label boxes hold whatever face the host substitutes for system-ui.
   * Undefined when there is no 2D context; the policy then estimates.
   */
  function labelMeasurer(): ((label: string) => number) | undefined {
    if (labelContext === null) return undefined;
    const style = getComputedStyle(labelProbe);
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if (font !== labelFont) {
      labelFont = font;
      labelWidths.clear();
    }
    const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
    return (label) => {
      let width = labelWidths.get(label);
      if (width === undefined) {
        labelContext.font = labelFont;
        width = Math.ceil(labelContext.measureText(label).width + padding);
        labelWidths.set(label, width);
      }
      return width;
    };
  }

  // Keep Chapter 1's two callouts on opposite sides of the real axis.
  // Measure at the larger guide font and leave space around every visible glyph.
  function introCalloutOffset(
    point: PlannedMarker,
    markers: readonly PlannedMarker[],
    rect: DOMRect,
    rem: number,
    measure: ReturnType<typeof labelMeasurer>,
  ) {
    const measured = measure?.(point.component.label) ?? 8 * rem;
    const halfWidth = (measured * (0.78 / 0.67)) / 2 + 0.5 * rem;
    const x = point.x * rect.width;
    const direction = point.component.period === 1 ? 1 : -1;
    for (let distance = 1.9; distance <= 7; distance += 0.25) {
      const offset = direction * distance * rem;
      const y = point.y * rect.height + offset;
      if (Math.min(y, rect.height - y) < 1.25 * rem) break;
      for (const shift of [0, -rem, rem, -2 * rem, 2 * rem]) {
        const center = x + shift;
        if (Math.min(center, rect.width - center) < halfWidth) continue;
        if (
          !markers.some(
            (m) =>
              Math.abs(m.x * rect.width - center) < halfWidth &&
              Math.abs(m.y * rect.height - y) < 1.2 * rem,
          )
        )
          return { x: shift, y: offset };
      }
    }
    return undefined;
  }

  /**
   * Shows the markers the density policy chooses (src/ui/marker-density.ts):
   * at most 40, lowest periods first, in catalog order. Moves the existing
   * buttons instead of rebuilding them on every frame. A rebuilt button drops
   * keyboard focus and vanishes under a pointer or a test between two reads.
   * Stale buttons are removed first so the survivors keep their order and
   * never move (moving a focused node blurs it).
   */
  function updateCatalogOverlay(): void {
    // The panel's mark must follow the selection even while the markers are hidden.
    catalogPanel.setSelected(state.selectedCatalogId);
    // The trail follows the frame on screen, like the markers, shown or not.
    const shownViewport = state.presentedViewport ?? state.viewport;
    nestingTrail.show(nestingLookup.trail(shownViewport.center, shownViewport.spanY));
    if (!state.catalogVisible) {
      catalogMarkers.clear();
      catalogOverlay.replaceChildren();
      return;
    }
    const rect = canvasStack.getBoundingClientRect();
    // The 1 px floor only matters before layout, while the canvas is 0x0.
    const measureLabel = labelMeasurer();
    const plan = planMarkers({
      index: catalogIndex,
      // The frame on screen, so markers stay registered to the image until a new one arrives.
      viewport: shownViewport,
      width: Math.max(1, Math.round(rect.width)),
      height: Math.max(1, Math.round(rect.height)),
      remPx: remPx(),
      selectedId: state.selectedCatalogId,
      labelWidthPx: measureLabel,
    });
    // A covered center remains reachable from the catalog panel.
    const handles = study.overlay.hidden
      ? []
      : [study.handles.a, study.handles.b].map((node) => node.getBoundingClientRect());
    const rem = remPx();
    const visible: HTMLButtonElement[] = [];
    for (const planned of plan.markers) {
      const radius = (rem * (planned.compact ? COMPACT_HIT_REM : MARKER_HIT_REM)) / 2;
      const x = rect.left + planned.x * rect.width,
        y = rect.top + planned.y * rect.height;
      if (
        handles.some(
          (h) =>
            x + radius > h.left &&
            x - radius < h.right &&
            y + radius > h.top &&
            y - radius < h.bottom,
        )
      )
        continue;
      const { component } = planned;
      let marker = catalogMarkers.get(component.id);
      if (marker === undefined) {
        marker = createCatalogMarker(component);
        catalogMarkers.set(component.id, marker);
      }
      if (component.period <= 2) {
        const offset = introCalloutOffset(planned, plan.markers, rect, rem, measureLabel);
        marker.classList.toggle('catalog-marker--room-for-callout', offset !== undefined);
        if (offset !== undefined) {
          marker.style.setProperty('--callout-x', String(offset.x) + 'px');
          marker.style.setProperty('--callout-y', String(offset.y) + 'px');
        }
      }
      marker.classList.toggle('catalog-marker--left-facing', planned.leftFacing);
      marker.classList.toggle('catalog-marker--compact', planned.compact);
      marker.classList.toggle('catalog-marker--label-hidden', !planned.labelVisible);
      marker.style.left = `${planned.x * 100}%`;
      marker.style.top = `${planned.y * 100}%`;
      const selected = component.id === state.selectedCatalogId;
      marker.classList.toggle('catalog-marker--selected', selected);
      if (selected) {
        marker.setAttribute('aria-current', 'true');
      } else {
        marker.removeAttribute('aria-current');
      }
      visible.push(marker);
    }
    reconcileMarkers(visible);
  }

  function reconcileMarkers(visible: readonly HTMLButtonElement[]) {
    const shown = new Set<Element>(visible);
    const focused = document.activeElement;
    if (focused?.parentElement === catalogOverlay && !shown.has(focused)) {
      renderCanvas.focus({ preventScroll: true });
    }
    for (const [id, marker] of catalogMarkers) {
      if (!shown.has(marker)) catalogMarkers.delete(id);
    }
    for (const child of [...catalogOverlay.children]) {
      if (!shown.has(child)) child.remove();
    }
    let cursor = catalogOverlay.firstElementChild;
    for (const marker of visible) {
      if (marker === cursor) {
        cursor = cursor.nextElementSibling;
      } else {
        catalogOverlay.insertBefore(marker, cursor);
      }
    }
  }

  const onDocumentKeydown = (event: KeyboardEvent): void => {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'k'
    ) {
      event.preventDefault();
      guidance.hide();
      navigation.find();
      return;
    }
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (guidance.hide()) {
      renderCanvas.focus({ preventScroll: true });
      return;
    }
    if (study.handles.cancel()) return;
    if (!pointerSession && state.interactionMode === 'line') {
      setInteractionMode('pan');
      return;
    }
    if (pointerSession !== undefined) {
      // An active pan or selection keeps Escape for itself.
      event.preventDefault();
      cancelPointerSession(true);
      return;
    }
    // Otherwise Escape anywhere restores a pressed legend isolation.
    legend.restore();
    if (
      event.target instanceof Node &&
      (catalogPanel.element.contains(event.target) ||
        inspector.element.contains(event.target) ||
        legend.element.contains(event.target))
    )
      navigation.map();
  };
  document.addEventListener('keydown', onDocumentKeydown);

  // Legend isolation recolors the frame on screen, silently: the status line
  // is a live region, and the legend's aria-pressed state is the
  // announcement. The legend resets isolation on a view change before the
  // new view is requested.
  legend.onIsolate(({ isolated, outlined }) => {
    state.isolatedPeriod = isolated;
    state.outlinedPeriod = outlined;
    if (state.semanticView !== 'period') return;
    if (renderTimer !== undefined) clearTimeout(renderTimer);
    requestRender();
  });

  semanticSelect.addEventListener('change', () => {
    state.semanticView = semanticSelect.value as SemanticView;
    study.setView(state.semanticView);
    semanticDescription.textContent = semanticViewDescription(state.semanticView);
    legend.update(state.semanticView);
    requestSemanticView();
  });

  qualitySelect.addEventListener('change', () => {
    state.qualityProfile = qualitySelect.value as QualityProfileId;
    study.refreshQuality();
    const profile = currentQualityProfile();
    qualityDescription.textContent = profile.description;
    // Plan §4 recommended framing, driven by the profile's period policy
    // (never a hardcoded period/iteration count): the guaranteed systematic
    // budget plus the honest opportunistic caveat.
    showFeedback(`${profile.label} quality selected · ${describePeriodPolicy(profile.policy)}`);
    scheduleRender(true);
    if (state.selectedPoint) {
      inspectPoint(state.selectedPoint, lookupCatalog(state.selectedCatalogId));
    }
  });

  function setInteractionMode(mode: InteractionMode): void {
    state.interactionMode = mode;
    study.handles.cancel();
    study.syncLine();
    canvasShell.classList.toggle('drawing-cut', mode === 'line');
    panToolButton.setAttribute('aria-pressed', String(mode === 'pan'));
    regionToolButton.setAttribute('aria-pressed', String(mode === 'region'));
    canvasShell.classList.toggle('explorer--region-tool', mode === 'region');
    updateInteractionHint(mode);
  }

  function updateInteractionHint(mode: InteractionMode) {
    const target = study.handles.activeName();
    const click = target ? 'click to move ' + target : 'click to inspect';
    interactionHint.textContent =
      mode === 'line'
        ? 'Drag to trace stability · Escape cancels'
        : mode === 'region'
          ? 'Drag a box to zoom · ' + click
          : 'Drag to pan · Shift-drag to zoom area · ' + click;
  }

  renderCanvas.addEventListener('mouseenter', () => {
    if (state.interactionMode === 'pan' && !study.handles.activeName())
      interactionHint.textContent = 'Click to inspect · Double-click to zoom · Shift-drag a box';
  });
  renderCanvas.addEventListener('mouseleave', () => updateInteractionHint(state.interactionMode));

  panToolButton.addEventListener('click', () => setInteractionMode('pan'));
  regionToolButton.addEventListener('click', () => setInteractionMode('region'));

  catalogToggle.addEventListener('click', () => {
    state.catalogVisible = !state.catalogVisible;
    catalogToggle.setAttribute('aria-pressed', String(state.catalogVisible));
    catalogStatus.textContent = state.catalogVisible ? 'Shown' : 'Hidden';
    showFeedback(
      state.catalogVisible
        ? 'Catalog overlay enabled. Named components appear as catalog data becomes available.'
        : 'Catalog overlay hidden.',
    );
    canvasShell.classList.toggle('explorer--catalog-visible', state.catalogVisible);
    updateCatalogOverlay();
  });

  resetButton.addEventListener('click', resetView);
  copyLinkButton.addEventListener('click', () => {
    void copyShareLink();
  });
  zoomInButton.addEventListener('click', () => zoom('in'));
  zoomOutButton.addEventListener('click', () => zoom('out'));

  renderCanvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoom(event.deltaY < 0 ? 'in' : 'out', canvasPoint(event), true);
    },
    { passive: false },
  );

  renderCanvas.addEventListener('pointerdown', (event) => {
    startPointerSession(event);
  });

  renderCanvas.addEventListener('pointermove', (event) => {
    if (pointerSession?.pointerId !== event.pointerId) return;
    // One layout read per event: the stack's box does not move while the canvas is translated.
    const rect = canvasStack.getBoundingClientRect();
    const latest = canvasPoint(event, rect);
    pointerSession.latest = latest;
    const dxCss = (latest.x - pointerSession.origin.x) * rect.width;
    const dyCss = (latest.y - pointerSession.origin.y) * rect.height;
    if (Math.hypot(dxCss, dyCss) > 3) state.dragging = true;
    if (!state.dragging) return;
    if (pointerSession.kind === 'line') {
      zoomSelection.style.left = String(pointerSession.origin.x * 100) + '%';
      zoomSelection.style.top = String(pointerSession.origin.y * 100) + '%';
      zoomSelection.style.width = String(Math.hypot(dxCss, dyCss)) + 'px';
      zoomSelection.style.transform = 'rotate(' + String(Math.atan2(dyCss, dxCss)) + 'rad)';
    } else if (pointerSession.kind === 'region') {
      updateZoomSelection(pointerSession.origin, latest);
    } else {
      const size = dimensions(rect);
      applyPresentationPreview(`translate3d(${dxCss}px, ${dyCss}px, 0)`);
      if (!pointerSession.feedbackMarked) {
        performance.mark('mi:interaction-feedback');
        pointerSession.feedbackMarked = true;
      }
      state.viewport = panViewport(
        pointerSession.viewport,
        size,
        dxCss * (size.width / rect.width),
        dyCss * (size.height / rect.height),
      );
      updateCoordinateReadout(size);
    }
  });

  const finishPointer = (event: PointerEvent): void => {
    if (pointerSession?.pointerId !== event.pointerId) return;
    if (renderCanvas.hasPointerCapture(event.pointerId)) {
      renderCanvas.releasePointerCapture(event.pointerId);
    }
    renderCanvas.classList.remove('explorer__canvas--grabbing');
    canvasShell.classList.remove('explorer--selecting');
    zoomSelection.classList.remove('zoom-selection--line');
    zoomSelection.removeAttribute('style');
    const session = pointerSession;
    if (session.kind === 'line') {
      setInteractionMode('pan');
      const size = dimensions();
      const toPoint = (p: CanvasPoint) =>
        pixelToComplex(session.viewport, size, p.x * size.width, p.y * size.height);
      if (state.dragging) study.trace([toPoint(session.origin), toPoint(session.latest)]);
      else inspectAt(session.origin);
    } else if (state.dragging && session.kind === 'region') {
      const rect = canvasStack.getBoundingClientRect();
      const widthCss = Math.abs(session.latest.x - session.origin.x) * rect.width;
      const heightCss = Math.abs(session.latest.y - session.origin.y) * rect.height;
      if (widthCss >= MIN_REGION_SIZE_PX && heightCss >= MIN_REGION_SIZE_PX) {
        const size = dimensions();
        const next = zoomViewportToRect(session.viewport, size, {
          x1: session.origin.x * size.width,
          y1: session.origin.y * size.height,
          x2: session.latest.x * size.width,
          y2: session.latest.y * size.height,
        });
        if (next.spanY === session.viewport.spanY) {
          showFeedback(
            session.viewport.spanY <= MIN_SCALE
              ? ZOOM_LIMIT_MESSAGE
              : 'That selection already covers the current view.',
          );
        } else {
          const centerX = ((session.origin.x + session.latest.x) / 2) * 100;
          const centerY = ((session.origin.y + session.latest.y) / 2) * 100;
          applyPresentationPreview(
            `scale(${session.viewport.spanY / next.spanY})`,
            `${centerX}% ${centerY}%`,
          );
          performance.mark('mi:interaction-feedback');
          remember(session.viewport);
          state.viewport = next;
          updateCoordinateReadout();
          showFeedback('Zoomed to selected area.');
          scheduleRender();
        }
      } else {
        inspectAt(session.latest);
      }
    } else if (state.dragging) {
      remember(session.viewport);
      scheduleRender();
    } else if (session.catalogInspect) {
      study.handles.place(session.catalogInspect.center);
      inspectPoint(session.catalogInspect.center, session.catalogInspect);
    } else {
      inspectAt(canvasPoint(event));
    }
    pointerSession = undefined;
    state.dragging = false;
  };
  renderCanvas.addEventListener('pointerup', finishPointer);
  renderCanvas.addEventListener('pointercancel', () => {
    cancelPointerSession(false);
  });

  /** One arrow-key pan of a tenth of the view; the image moves by (sx, sy) steps. */
  function panByKey(sx: number, sy: number): void {
    if (pointerSession?.kind === 'line') cancelPointerSession(false);
    remember();
    applyPresentationPreview(`translate3d(${sx * 10}%, ${sy * 10}%, 0)`);
    performance.mark('mi:interaction-feedback');
    const size = dimensions();
    state.viewport = panViewport(
      state.viewport,
      size,
      sx * size.width * 0.1,
      sy * size.height * 0.1,
    );
    scheduleRender();
    updateCoordinateReadout();
  }

  function zoomToPoint() {
    const center = state.selectedPoint;
    if (!center) {
      showFeedback('Select a point first.');
      return;
    }
    cancelPointerSession(false);
    const entry = lookupCatalog(state.selectedCatalogId);
    const spanY = Math.max(
      MIN_SCALE,
      Math.min(state.viewport.spanY / 2, entry ? zoomSpanFor(entry) : state.viewport.spanY / 4),
    );
    if (
      spanY === state.viewport.spanY &&
      center.re === state.viewport.center.re &&
      center.im === state.viewport.center.im
    ) {
      showFeedback(ZOOM_LIMIT_MESSAGE);
      return;
    }
    remember();
    clearPresentationPreview();
    state.viewport = { center, spanY };
    updateCoordinateReadout();
    scheduleRender(true);
    navigation.map();
  }
  canvasStack.addEventListener('dblclick', (event) => {
    if (study.guided() || state.interactionMode !== 'pan' || event.shiftKey) return;
    if (
      event.target === renderCanvas ||
      (event.target instanceof Element && event.target.closest('.catalog-marker'))
    )
      zoomToPoint();
  });
  const mapKeys = new Map<string, () => void>([
    ['Backspace', navigation.back],
    ['e', navigation.evidence],
    ['l', navigation.legend],
    ['f', navigation.find],
    ['z', zoomToPoint],
    ['a', () => study.pick(0)],
    ['b', () => study.pick(1)],
  ]);
  canvasStack.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (
      event.target !== renderCanvas &&
      !(event.target instanceof Element && event.target.closest('.catalog-marker'))
    )
      return;
    const action = mapKeys.get(event.key);
    if (!action) return;
    event.preventDefault();
    action();
  });
  renderCanvas.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case '+':
      case '=':
        zoom('in');
        break;
      case '-':
      case '_':
        zoom('out');
        break;
      case '0':
      case 'Home':
        resetView();
        break;
      case 'ArrowLeft':
        panByKey(1, 0);
        break;
      case 'ArrowRight':
        panByKey(-1, 0);
        break;
      case 'ArrowUp':
        panByKey(0, 1);
        break;
      case 'ArrowDown':
        panByKey(0, -1);
        break;
      case 'Enter':
        inspectAt({ x: 0.5, y: 0.5 });
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  function handleWorkerMessage(message: WorkerToMainMessage): void {
    switch (message.type) {
      case 'frame':
        presentFrame(message);
        break;
      case 'inspection': {
        if (message.requestId !== state.activeInspectionRequestId) break;
        const coordinate = formattedSelectedPoint(message.result.point);
        study.select(message.result.point, message.result.orbit);
        inspector.show(
          message.result,
          lookupCatalog(state.selectedCatalogId),
          currentQualityProfile(),
          coordinate,
        );
        selectedPointStatus.textContent = `Selected point c = ${coordinate}. Outcome: ${message.result.orbit.status.replace('-', ' ')}.`;
        break;
      }
      case 'portrait':
        if (message.requestId !== state.activeInspectionRequestId) break;
        inspector.showPortrait(message.portrait);
        break;
      case 'child-component':
        if (message.requestId !== state.activeChildRequestId) break;
        showChild(message);
        break;
      case 'cancel-ack':
        performance.mark('mi:cancellation-acknowledged', {
          detail: { requestId: message.requestId },
        });
        renderTraces.recordCancellationAck(message.requestId, performance.now());
        break;
      case 'cancelled':
        performance.mark('mi:cancellation-quiesced', {
          detail: { requestId: message.requestId },
        });
        renderTraces.recordCancellationQuiesced(message.requestId, performance.now());
        break;
      case 'error':
        break;
    }
  }

  const workerClient = new RendererWorkerClient(
    () =>
      new Worker(new URL('../worker/render.worker.ts', import.meta.url), {
        type: 'module',
        name: 'mandelbrot-renderer',
      }),
    {
      onMessage: handleWorkerMessage,
      onRecovering: () => {
        renderTraces.failOpenRequests();
        status.className = 'status status--working';
        statusText.textContent = 'Renderer interrupted. Recovering automatically…';
        retryRendererButton.hidden = true;
      },
      onPersistentFailure: () => {
        renderTraces.failOpenRequests();
        clearPresentationPreview();
        status.className = 'status status--error';
        statusText.textContent = 'Renderer could not recover. Controls remain available.';
        retryRendererButton.hidden = false;
        requestCatalogCore();
      },
    },
  );
  retryRendererButton.addEventListener('click', () => {
    status.className = 'status status--working';
    statusText.textContent = 'Retrying renderer…';
    retryRendererButton.hidden = true;
    workerClient.retry();
  });
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
    window.__MI_PHASE1_TEST__ = {
      failRenderer: () => workerClient.simulateUnexpectedFailure(),
    };
  }

  const resizeObserver = new ResizeObserver(() => scheduleRender());
  resizeObserver.observe(canvasStack);
  study.setView(state.semanticView);
  study.start();
  scheduleRender(true);
  restoreFromLink();

  return () => {
    if (renderTimer !== undefined) clearTimeout(renderTimer);
    if (feedbackTimer !== undefined) clearTimeout(feedbackTimer);
    if (urlTimer !== undefined) clearTimeout(urlTimer);
    if (noticeTimer !== undefined) clearTimeout(noticeTimer);
    resizeObserver.disconnect();
    study.dispose();
    longTaskObserver?.disconnect();
    document.removeEventListener('keydown', onDocumentKeydown);
    workerClient.dispose();
    if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') delete window.__MI_PHASE1_TEST__;
    delete window.__miRenderTrace;
    perfHook = undefined;
    host.replaceChildren();
  };
}

function createHeader(showGuidance: () => void): HTMLElement {
  const header = element('header', { className: 'site-header' });
  const identity = element('div', { className: 'identity' });
  const mark = element('span', {
    className: 'identity__mark',
    text: 'M',
    attributes: { 'aria-hidden': 'true' },
  });
  const title = element('div');
  title.append(
    element('h1', { className: 'identity__title', text: 'Mandelbrot Interiority' }),
    element('p', {
      className: 'identity__subtitle',
      text: 'A structural view from the inside',
    }),
  );
  identity.append(mark, title);
  const aboutButton = button('', {
    className: 'icon-button icon-button--quiet',
    title: 'How to use the explorer',
  });
  setIcon(aboutButton, 'info', 'Help');
  aboutButton.addEventListener('click', showGuidance);
  header.append(identity, aboutButton);
  return header;
}

function createGuidance(onDismiss: () => void): {
  readonly element: HTMLElement;
  readonly show: () => void;
  readonly hide: () => boolean;
} {
  const root = element('section', {
    className: location.hash.startsWith('#study/') ? 'guidance' : 'guidance guidance--visible',
    attributes: {
      'aria-labelledby': 'guidance-title',
    },
  });
  const heading = element('h2', {
    text: 'Start with structure',
    attributes: { id: 'guidance-title' },
  });
  const copy = element('p', {
    text: 'In Stability, brighter regions attract faster. Select a point to see its orbit and evidence.',
  });
  const touch = element('p', {
    className: 'guidance-touch',
    text: 'Tap a point to inspect it. Drag to pan and use + or − to zoom. Brighter areas attract faster.',
  });
  const tips = element('ul', { className: 'guidance__tips' });
  for (const tip of [
    'Drag to pan. Scroll or use + and − to zoom.',
    'Shift-drag to zoom into a box. Back retraces your path.',
    'Double-click a point to zoom in. Use Find to jump to a component.',
  ]) {
    tips.append(element('li', { text: tip }));
  }
  const dismiss = button('Explore', { className: 'primary-button' });
  const hide = (): boolean => {
    if (!root.classList.contains('guidance--visible')) return false;
    performance.mark('mi:guidance-interaction');
    root.classList.remove('guidance--visible');
    return true;
  };
  const closeGuide = () => {
    hide();
    onDismiss();
  };
  dismiss.addEventListener('click', closeGuide);
  const close = button('', {
    className: 'icon-button icon-button--quiet guidance__close',
    title: 'Dismiss guide',
  });
  setIcon(close, 'close');
  close.setAttribute('aria-label', 'Dismiss guide');
  close.addEventListener('click', closeGuide);
  const shortcuts = element('details', { className: 'map-keys' });
  shortcuts.append(element('summary', { text: 'Keyboard shortcuts' }));
  for (const [key, description] of [
    ['Ctrl / ⌘ + K', 'Find from anywhere'],
    ['F', 'Find from the map'],
    ['E', 'Point evidence'],
    ['L', 'Legend'],
    ['Z', 'Zoom to selection'],
    ['A / B', 'Choose or pin a point in comparisons'],
    ['Backspace', 'Previous map view'],
    ['Esc', 'Cancel or return to map'],
  ] as const) {
    const row = element('div');
    row.append(element('kbd', { text: key }), description);
    shortcuts.append(row);
  }
  root.append(close, heading, copy, tips, touch, dismiss, shortcuts);
  return {
    element: root,
    hide,
    show: () => {
      root.classList.add('guidance--visible');
      root.scrollIntoView({ block: 'nearest' });
      shortcuts.open = true;
      dismiss.focus({ preventScroll: true });
    },
  };
}

function createInspector(onChild: (rotation: ChildRotation, period: number) => void): {
  readonly element: HTMLElement;
  readonly loading: (coordinate: string, component?: CatalogComponent) => void;
  readonly show: (
    result: InspectionResult,
    component: CatalogComponent | undefined,
    quality: QualityProfile,
    coordinate: string,
  ) => void;
  readonly showPortrait: (portrait: DynamicsPortrait) => void;
  readonly clear: () => void;
} {
  const root = element('section', {
    className: 'inspector',
    attributes: { 'aria-labelledby': 'inspector-heading' },
  });
  const heading = element('h2', {
    className: 'eyebrow',
    text: 'Point evidence',
    attributes: { id: 'inspector-heading' },
  });
  const body = element('div', { className: 'inspector__body' });
  const help = element('details', { className: 'measurement-help' });
  help.append(element('summary', { text: 'How to read these values' }));
  const definitions = element('dl');
  for (const [term, description] of [
    ['Detected period p', 'The number of iterations in one complete attracting cycle.'],
    [
      'Multiplier magnitude |λ|',
      'How much a nearby displacement shrinks after one complete cycle. Smaller means stronger attraction; values approaching 1 are weaker.',
    ],
    [
      'Multiplier angle arg λ',
      'How much that displacement rotates after one complete cycle. It is shown in degrees and encoded as hue plus stripe orientation in Multiplier view.',
    ],
    [
      'Stability exponent κ',
      'Attraction strength per iteration: κ = −ln|λ| / p. Larger values settle faster; ∞ marks a superattracting center.',
    ],
    [
      'Quality',
      'The numerical search budget. Quality systematically checks through the profile’s period ceiling within its iteration budget; higher periods may appear when independently found and verified, but unresolved still means no claim within that budget.',
    ],
  ] as const) {
    definitions.append(element('dt', { text: term }), element('dd', { text: description }));
  }
  help.append(definitions);
  root.append(heading, body, help);

  const clear = (): void => {
    replaceChildren(body, [
      element('p', {
        className: 'empty-state',
        text: 'Select a point in the image to examine its classification and supporting evidence.',
      }),
    ]);
  };

  const annotation = (component: CatalogComponent | undefined): HTMLElement | undefined =>
    component?.annotation === undefined
      ? undefined
      : element('p', { className: 'inspector__annotation', text: component.annotation });

  const head = (coordinate: string, component: CatalogComponent | undefined) => [
    component
      ? element('h3', {
          className: 'inspector__selection',
          text: component.label,
        })
      : undefined,
    annotation(component),
    referencesLine(component?.references),
    element('p', {
      className: 'inspector__coordinate',
      text: `c = ${coordinate}`,
    }),
  ];

  const loading = (coordinate: string, component?: CatalogComponent): void => {
    replaceChildren(body, [
      ...head(coordinate, component),
      element('p', { className: 'loading-line', text: 'Computing evidence…' }),
    ]);
  };

  const show = (
    result: InspectionResult,
    component: CatalogComponent | undefined,
    quality: QualityProfile,
    coordinate: string,
  ): void => {
    const orbit = result.orbit;
    const statusLabel: Record<typeof orbit.status, string> = {
      escaped: 'Escaped',
      'attracting-cycle': 'Attracting cycle',
      unresolved: 'Unresolved',
    };
    const badge = element('p', {
      className: `classification classification--${orbit.status} inspector__classification`,
      text: statusLabel[orbit.status],
    });
    const facts = element('dl', { className: 'facts' });
    const addFact = (term: string, value: string | Node, valueClassName?: string): void => {
      const description = element('dd', valueClassName ? { className: valueClassName } : {});
      description.append(value);
      facts.append(element('dt', { text: term }), description);
    };
    addFact('Parameter c', coordinate);
    if (component) {
      addFact('Catalog period', String(component.period));
      addFact('Internal address', component.internalAddress.join(' → '));
      if (component.angledInternalAddress) {
        addFact('Angled internal address', angledAddressChain(component.angledInternalAddress));
      }
      if (component.characteristicRays) {
        addFact(
          'Parameter ray pair',
          component.characteristicRays
            .map((ray) => `${ray.numerator}/${ray.denominator}`)
            .join(' and '),
        );
      }
    }
    addFact('Iterations', String(orbit.iterations));
    addFact('Quality', `${quality.label} · ${describePeriodPolicy(quality.policy)}`);
    if (orbit.status === 'escaped') {
      addFact('Escape iteration', String(orbit.escapeIteration));
      addFact('Final magnitude', Math.sqrt(orbit.magnitudeSquared).toPrecision(7));
    }
    if (orbit.status === 'attracting-cycle') {
      addFact('Detected period', String(orbit.period));
      addFact('Multiplier magnitude', orbit.multiplierMagnitude.toPrecision(7));
      addFact(
        'Multiplier angle',
        orbit.multiplierMagnitude === 0
          ? 'Undefined at zero'
          : `${((orbit.multiplierAngle * 180) / Math.PI).toFixed(3)}°`,
      );
      addFact(
        'Stability exponent κ',
        Number.isFinite(orbit.stabilityExponent) ? orbit.stabilityExponent.toPrecision(7) : '∞',
      );
      // Origin metadata (plan invariant 8): independently found higher
      // periods may be displayed only after verification and with their
      // origin. evidenceSource never changes acceptance or the quality
      // barrier — it names how the candidate was proposed.
      if (orbit.evidenceSource !== undefined) {
        addFact('Evidence source', formatEvidenceSource(orbit.evidenceSource, orbit.evidence));
      }
    }
    addFact(
      'Evidence',
      orbit.evidence.length > 0
        ? orbit.evidence.map(formatEvidence).join(', ')
        : 'No conclusive evidence at current quality',
      'inspector__evidence',
    );
    portrait = createPortraitFigure(orbit, coordinate);
    replaceChildren(body, [
      ...head(coordinate, component),
      badge,
      facts,
      orbit.status === 'attracting-cycle'
        ? componentLens(orbit.period, orbit.multiplierMagnitude, orbit.multiplierAngle, onChild)
        : undefined,
      portrait.element,
    ]);
  };

  let portrait: PortraitFigure | undefined;
  const showPortrait = (value: DynamicsPortrait): void => {
    portrait?.draw(value);
  };

  clear();
  return { element: root, loading, show, showPortrait, clear };
}

interface PortraitFigure {
  readonly element: HTMLElement;
  readonly draw: (portrait: DynamicsPortrait) => void;
}

/**
 * The inspector's dynamical-plane companion: the filled Julia set of the
 * inspected c with its critical orbit and attracting cycle (computed in the
 * render worker, src/domain/dynamics-portrait.ts). Display only.
 */
function createPortraitFigure(orbit: OrbitResult, coordinate: string): PortraitFigure {
  const figure = element('figure', { className: 'portrait' });
  const canvas = element('canvas', {
    className: 'portrait__canvas',
    attributes: { role: 'img', 'aria-label': `Dynamical plane for c = ${coordinate}: computing` },
  });
  canvas.width = 2 * DYNAMICS_PORTRAIT_SIZE;
  canvas.height = 2 * DYNAMICS_PORTRAIT_SIZE;
  const caption = element('figcaption', {
    className: 'portrait__caption',
    text:
      orbit.status === 'attracting-cycle'
        ? 'Dynamical plane: the filled Julia set of z² + c, lighter where points settle onto the cycle faster. The line is the orbit of 0; numbered dots are the attracting cycle.'
        : 'Dynamical plane: the filled Julia set of z² + c. The line is the orbit of 0.',
  });
  figure.append(element('h3', { className: 'eyebrow', text: 'Dynamical plane' }), canvas, caption);

  const draw = (portrait: DynamicsPortrait): void => {
    const context = canvas.getContext('2d');
    if (!context) return;
    const raster = new OffscreenCanvas(portrait.size, portrait.size);
    raster.getContext('2d')?.putImageData(new ImageData(portrait.rgba, portrait.size), 0, 0);
    context.imageSmoothingEnabled = true;
    context.drawImage(raster, 0, 0, canvas.width, canvas.height);

    const toX = (re: number): number => ((re + portrait.span / 2) / portrait.span) * canvas.width;
    const toY = (im: number): number => ((portrait.span / 2 - im) / portrait.span) * canvas.height;
    const points = portrait.orbit;
    context.lineWidth = 2;
    context.strokeStyle = 'rgb(255 255 255 / 72%)';
    context.beginPath();
    for (let index = 0; index + 1 < points.length; index += 2) {
      const x = toX(points[index] ?? 0);
      const y = toY(points[index + 1] ?? 0);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.fillStyle = 'white';
    context.beginPath();
    context.arc(toX(0), toY(0), 4, 0, 2 * Math.PI);
    context.fill();

    const cycle = portrait.cycle;
    const period = cycle.length / 2;
    const numbered = period <= 12;
    context.font = 'bold 15px ui-monospace, monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let k = 0; k < period; k += 1) {
      const x = toX(cycle[2 * k] ?? 0);
      const y = toY(cycle[2 * k + 1] ?? 0);
      context.fillStyle = '#111518';
      context.strokeStyle = 'white';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, numbered ? 11 : 4, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
      if (numbered) {
        context.fillStyle = 'white';
        context.fillText(String(k + 1), x, y + 1);
      }
    }
    canvas.setAttribute(
      'aria-label',
      period > 0
        ? `Dynamical plane for c = ${coordinate}: the orbit of 0 settles onto an attracting cycle of period ${period}.`
        : orbit.status === 'escaped'
          ? `Dynamical plane for c = ${coordinate}: the orbit of 0 escapes; the Julia set is disconnected.`
          : `Dynamical plane for c = ${coordinate}: no attracting cycle is drawn.`,
    );
    figure.dataset['cyclePoints'] = String(period);
  };

  return { element: figure, draw };
}

const LENS_TICKS: readonly (readonly [number, number])[] = [
  [1, 2],
  [1, 3],
  [2, 3],
  [1, 4],
  [3, 4],
  [1, 8],
  [1, 5],
  [2, 5],
  [3, 5],
  [4, 5],
];

/**
 * The component lens (UI review, Proposal B): every hyperbolic component is
 * a copy of the unit disk through its multiplier λ. Draws that disk with the
 * |λ| rings and internal rays of the multiplier view's contours, the p/q
 * points where child components attach, and the inspected point's λ. Built
 * from the inspection's |λ| and arg λ only; no orbit work on this thread.
 */
function componentLens(
  period: number,
  magnitude: number,
  angle: number,
  onChild: (rotation: ChildRotation, period: number) => void,
): HTMLElement {
  const radius = 64;
  const svg = svgElement('svg', {
    class: 'lens__disk',
    viewBox: '-100 -100 200 200',
    role: 'img',
    'aria-label': `Multiplier disk of this period-${period} component: λ at |λ| ${magnitude.toFixed(3)}, ${((angle * 180) / Math.PI).toFixed(1)}°`,
  });
  svg.append(svgElement('circle', { class: 'lens__fill', r: String(radius) }));
  for (const ring of [0.25, 0.5, 0.75]) {
    svg.append(svgElement('circle', { class: 'lens__ring', r: String(radius * ring) }));
  }
  svg.append(svgElement('circle', { class: 'lens__edge', r: String(radius) }));
  const point = (r: number, theta: number): [number, number] => [
    r * Math.cos(theta),
    -r * Math.sin(theta),
  ];
  // The labelled ticks are buttons, laid over the disk, that zoom to that child.
  const plane = element('div', { className: 'lens__plane' });
  for (const [p, q] of LENS_TICKS) {
    const theta = (2 * Math.PI * p) / q;
    const [x, y] = point(radius, theta);
    svg.append(
      svgElement('circle', { class: 'lens__tick', cx: x.toFixed(2), cy: y.toFixed(2), r: '2.5' }),
    );
    if (q <= 4 || q === 8) {
      const child = button('', { className: 'lens__child' });
      child.setAttribute('aria-label', `Zoom to the ${p}/${q} child, period ${q * period}`);
      child.title = `${p}/${q} turn per return · ${period} × ${q} = period ${q * period}`;
      const [hx, hy] = point(radius + 8, theta);
      child.style.left = `${((hx + 100) / 2).toFixed(2)}%`;
      child.style.top = `${((hy + 100) / 2).toFixed(2)}%`;
      child.addEventListener('click', () => onChild({ numerator: p, denominator: q }, period));
      plane.append(child);
      const [lx, ly] = point(radius + 16, theta);
      const label = svgElement('text', {
        class: 'lens__label',
        x: lx.toFixed(2),
        y: ly.toFixed(2),
      });
      label.textContent = `${p}/${q}`;
      svg.append(label);
    }
  }
  const [rootX, rootY] = point(radius + 18, 0);
  const root = svgElement('text', {
    class: 'lens__label',
    x: rootX.toFixed(2),
    y: rootY.toFixed(2),
  });
  root.textContent = 'root';
  svg.append(root);
  const [edgeX, edgeY] = point(radius, angle);
  svg.append(
    svgElement('line', {
      class: 'lens__ray',
      x1: '0',
      y1: '0',
      x2: edgeX.toFixed(2),
      y2: edgeY.toFixed(2),
    }),
  );
  const [lambdaX, lambdaY] = point(radius * Math.min(1, magnitude), angle);
  svg.append(
    svgElement('circle', {
      class: 'lens__lambda',
      cx: lambdaX.toFixed(2),
      cy: lambdaY.toFixed(2),
      r: '5',
    }),
  );

  plane.prepend(svg);
  const figure = element('figure', { className: 'lens' });
  const caption = element('figcaption', { className: 'lens__caption' });
  caption.append(
    element('p', {
      text: `One return takes ${period} ${period === 1 ? 'step' : 'steps'}. The dot shows how a tiny deviation changes after that return. Its distance from the center gives the fraction left. The rings mark 25%, 50% and 75%.`,
    }),
    element('strong', { text: 'Choose a fraction to visit a child' }),
    element('p', {
      text: `From period ${period}, 1/2 leads to period ${2 * period}, 1/4 to period ${4 * period} and 1/8 to period ${8 * period}.`,
    }),
  );
  const why = element('details');
  why.append(
    element('summary', { text: 'Why does the period multiply?' }),
    element('p', {
      text: `The multiplier λ describes both shrinking and turning. At the rim, |λ| = 1. At 1/4, a tiny deviation turns 90° per return. Four returns bring its direction back, taking 4 × ${period} = ${4 * period} steps. The satellite cycle that appears there has that period.`,
    }),
    element('p', {
      text: 'At 1/8 the turn is 45°, so it takes eight returns. For a reduced fraction p/q, the turn is p/q of a circle and q is the first number of returns that restores the direction. That is why 1/4 and 3/4 lead to different children of the same period.',
    }),
    element('p', {
      text: 'These are angles in the multiplier disk. The corresponding attachment points on the map need not be evenly spaced.',
    }),
  );
  caption.append(why);
  figure.append(element('h3', { className: 'eyebrow', text: 'Component lens' }), plane, caption);
  return figure;
}

function semanticViewDescription(view: SemanticView): string {
  return SEMANTIC_VIEWS.find((candidate) => candidate.id === view)?.description ?? '';
}

function formatEvidence(evidence: string): string {
  return evidence
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Human labels for the evidenceSource vocabulary (src/domain/period-policy.ts).
 * The 'fallback' label names the systematic orbit scan honestly — it is what
 * ran — without suggesting a degraded or less trustworthy result: orbit-path
 * acceptances go through the common verifier and the analytic paths (the
 * closed forms of periods 1-3 and the certified period-4 solve) accept by its
 * attraction margin; neither is a weaker claim.
 */
const EVIDENCE_SOURCE_LABELS: Readonly<Record<EvidenceSource, string>> = Object.freeze({
  analytic: 'Analytic closed form', // periods 1-3; period 4 is labelled in formatEvidenceSource
  checkpoint: 'Checkpoint schedule',
  catalog: 'Catalog seed',
  chart: 'Local chart prediction',
  algebraic: 'Algebraic relation',
  fallback: 'Systematic orbit scan',
});

/** The period-4 solve is certified, not a closed form (ADR 0013 Decision 5). */
function formatEvidenceSource(source: EvidenceSource, evidence: readonly EvidenceFlag[]): string {
  if (source === 'analytic' && evidence.includes('analytic-period-4-component')) {
    return 'Certified analytic solve';
  }
  return EVIDENCE_SOURCE_LABELS[source];
}
