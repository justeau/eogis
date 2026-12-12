/**
 * Skeleton of an editor while its code loads, the same as the one index.html draws before
 * any script (see `.boot` in index.css): the page shows at once, then fills in.
 * `inner`: inside the editor frame (the real header is already there).
 */
export function EditorSkeleton({ module, inner = false }) {
  return (
    <div className={`boot is-live${inner ? ' is-inner' : ''}`} data-module={module} aria-hidden="true">
      {!inner && (
        <div className="boot-header">
          <img src="/icons/eogis-64.png" alt="" width="28" height="28" />
        </div>
      )}
      <div className="boot-toolbar" />
      <div className="boot-body">
        <div className="boot-page" />
      </div>
    </div>
  );
}
