import "./styles/index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionProvider } from "./motion/MotionProvider";
import { installTilt } from "./motion/tilt";
import { createAppRouter } from "./routes/router";
import { ThemeProvider } from "./theme/theme";

const router = createAppRouter();
// Route changes animate from the second navigation on; the first paint never fades in.
const stopWatching = router.subscribe("onResolved", () => {
  stopWatching();
  requestAnimationFrame(() => (document.documentElement.dataset.ready = ""));
});
installTilt();
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <MotionProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </MotionProvider>
    </ThemeProvider>
  </StrictMode>,
);
