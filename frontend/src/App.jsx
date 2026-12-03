import { useEffect } from "react";
import AppRoutes from "./routes/AppRoutes";
import CallUI from "./features/call/components/CallUI";

function App() {
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark" || savedTheme === "light") {
      document.documentElement.setAttribute("data-theme", savedTheme);
    }
  }, []);

  return (
    <>
      <AppRoutes />
      <CallUI />
    </>
  );
}

export default App;