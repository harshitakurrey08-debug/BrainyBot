import { Component, lazy, Suspense } from "react";
import "./AIContent.css";

const AIContent = lazy(() => import("./AIContent"));

// Keep the source readable if the renderer fails to load or parse a response.
export class RichContent extends Component {
  state = { failed: false, text: this.props.text };

  static getDerivedStateFromProps({ text }, state) {
    return text === state.text ? null : { text, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { text } = this.props;
    const fallback = <div className="whitespace-pre-wrap wrap-anywhere leading-7">{text}</div>;
    if (this.state.failed) return fallback;
    return <Suspense fallback={fallback}><AIContent text={text} /></Suspense>;
  }
}
