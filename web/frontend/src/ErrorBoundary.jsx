import React from "react";

const copy = {
  site: {
    ru: { mark: "Зодиак", text: "Error: сайт сломался. Админ уже его чинит. Подождите", retry: "Повторить" },
    en: { mark: "Zodiac", text: "Error: the site is down. The admin is already fixing it. Please wait.", retry: "Try again" },
  },
  admin: { text: "Администрирование недоступно.", retry: "Повторить" },
};

// A rendering error must not leave a blank page: the visitor sees the fixed text and can retry.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  retry() {
    this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    if (this.props.admin) {
      return (
        <main className="admin-main">
          <div className="admin-card">
            <p role="alert">{copy.admin.text}</p>
            <button type="button" onClick={this.retry}>{copy.admin.retry}</button>
          </div>
        </main>
      );
    }
    const text = copy.site[this.props.language === "en" ? "en" : "ru"];
    return (
      <div className="zodiac-page">
        <main className="zodiac-main">
          <section className="page-section">
            <p className="hero-description">Horoscope</p>
            <h1 className="page-heading" tabIndex={-1}>{text.mark}</h1>
            <p className="page-lead" role="alert">{text.text}</p>
            <p className="page-actions">
              <button type="button" className="page-link" onClick={this.retry}>{text.retry}</button>
            </p>
          </section>
        </main>
      </div>
    );
  }
}
