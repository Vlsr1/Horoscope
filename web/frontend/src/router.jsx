import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";

function currentPath() {
  return window.location.pathname;
}

// Page swaps run inside a View Transition when the browser supports it
// and the visitor has not asked for reduced motion.
function withViewTransition(render) {
  if (typeof document.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(() => flushSync(render));
    return;
  }
  render();
}

export function navigate(path) {
  if (path === currentPath()) {
    return;
  }
  withViewTransition(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  window.scrollTo(0, 0);
}

export function useRoute() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const update = () => withViewTransition(() => setPath(currentPath()));
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return path;
}

export function Link({ to, children, ...rest }) {
  return (
    <a
      href={to}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
          return;
        }
        event.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
