import { Component } from "react";

// Sin esto, un error al pintar desmonta toda la app y deja la pantalla en blanco.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: 24, textAlign: "center", fontFamily: "sans-serif", color: "#212529", background: "#fff", minHeight: "100vh" }}>
        <p>La aplicación ha tenido un error.</p>
        <p style={{ fontSize: 12, color: "#868e96", wordBreak: "break-word" }}>{String(error.message || error)}</p>
        <button type="button" onClick={() => window.repararApp()} style={{ fontSize: 16, padding: "10px 20px" }}>
          Recargar
        </button>
      </div>
    );
  }
}
