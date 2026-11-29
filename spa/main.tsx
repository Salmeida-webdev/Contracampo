import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ContracampoApp } from "../components/contracampo-app";
import "../app/globals.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Elemento raiz do Contracampo não encontrado.");

createRoot(rootElement).render(
  <StrictMode>
    <ContracampoApp />
  </StrictMode>,
);
