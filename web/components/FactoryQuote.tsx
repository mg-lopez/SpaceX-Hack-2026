export function FactoryQuote() {
  return (
    <article className="quote-sheet" aria-label="Seller quotation">
      <header className="quote-sheet__head">
        <div>
          <p className="quote-sheet__eyebrow">Seller quotation</p>
          <h2>Valencia Audio Works</h2>
          <p className="quote-sheet__meta">
            To: English buyer · Direct OEM · No distributor
          </p>
        </div>
        <div className="quote-sheet__stamp">QUOTE</div>
      </header>

      <p className="quote-sheet__product">Wireless headphones</p>

      <dl className="quote-sheet__numbers">
        <div>
          <dt>Unit price</dt>
          <dd>£20</dd>
        </div>
        <div>
          <dt>Minimum order</dt>
          <dd>1,000</dd>
        </div>
        <div>
          <dt>Pay in</dt>
          <dd>30 days</dd>
        </div>
      </dl>

      <footer className="quote-sheet__foot">
        Valid 14 days · Ex-works Valencia · Sample lead time 2 weeks
      </footer>
    </article>
  );
}
