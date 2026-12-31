import { Component } from "react";
import { ErrorNote } from "./ErrorNote.jsx";

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorNote
        error={{ message: `${this.props.name}没能显示出来，其它部分仍可使用。` }}
        onRetry={() => this.setState({ failed: false })}
      />
    );
  }
}
