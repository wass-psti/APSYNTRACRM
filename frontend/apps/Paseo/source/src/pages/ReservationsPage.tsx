import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { guestSubmissionConfigured } from '../guest/guestReservation';
import { LucideIcon } from '../components/ui/LucideIcon';

export function ReservationsPage() {
  const navigate = useNavigate();
  const [receiptId, setReceiptId] = useState('');
  const [receiptToken, setReceiptToken] = useState('');
  const receiptDetailsValid = /^[a-zA-Z0-9_-]{8,128}$/.test(receiptId) && receiptToken.length >= 16;

  return (
    <section className="container section booking-section reservations-page">
      <div className="reservations-hero">
        <div className="reservations-hero-copy">
          <div className="eyebrow eyebrow-dark">
            <span className="eyebrow-dot" aria-hidden="true" />
            RESERVATIONS / GUEST RECEIPTS
          </div>
          <h1 className="page-title">My bookings.</h1>
          <p className="page-lede">
            Access your reservation receipt using its reference and private access code. A customer-wide booking history is not available on this page.
          </p>
          <div className="reservations-hero-meta" aria-label="Dashboard preview details">
            <span><i aria-hidden="true" /> Guest receipt retrieval</span>
          </div>
        </div>

        <aside className="reservations-status-card" role="note">
          <div className="reservations-status-topline">
            <span>BOOKING RECEIPTS</span>
            <span className="reservations-preview-pill">RECEIPT ACCESS</span>
          </div>
          <div className="reservations-status-icon" aria-hidden="true"><LucideIcon name="lock" size={36} /></div>
          <strong>Reservation history unavailable here</strong>
          <p>Use your booking reference and private access code to view a receipt. A full booking history is not available here.</p>
          <div className="reservations-status-footer">
            <span>RECEIPT ACCESS</span>
            <strong><i aria-hidden="true" /> {guestSubmissionConfigured ? 'Configured' : 'Not configured'}</strong>
          </div>
        </aside>
      </div>

      <section className="booking-panel reservations-panel" aria-labelledby="reservations-overview-heading">
        <div className="reservations-panel-heading">
          <div>
            <p className="reservations-section-kicker">01 / BOOKING OVERVIEW</p>
            <h2 className="review-heading" id="reservations-overview-heading">Your reservations</h2>
          </div>
          <span className="reservations-status-tag"><i aria-hidden="true" /> No account history</span>
        </div>

        <div className="booking-empty reservations-empty" role="status">
          <span className="reservations-empty-icon" aria-hidden="true"><LucideIcon name="calendar-days" size={36} /></span>
          <div>
            <strong>No reservation list available.</strong>
            <p>Use your reservation ID and private receipt code below to retrieve an existing booking receipt.</p>
          </div>
        </div>

        <div className="booking-actions reservations-actions">
          <Link className="button button-primary" to="/book">
            Explore courts and times <LucideIcon name="arrow-up-right" size={14} />
          </Link>
        </div>
      </section>

      <form className="booking-panel guest-receipt-lookup reservations-receipt-panel" aria-labelledby="guest-receipt-heading"
        onSubmit={(event) => {
          event.preventDefault();
          if (!/^[a-zA-Z0-9_-]{8,128}$/.test(receiptId) || receiptToken.length < 16) return;
          navigate(`/reservation/receipt/${encodeURIComponent(receiptId)}#access=${encodeURIComponent(receiptToken)}`);
        }}>
        <div className="reservations-receipt-intro">
          <p className="reservations-section-kicker">02 / GUEST ACCESS</p>
          <h2 className="review-heading" id="guest-receipt-heading">Retrieve a guest reservation receipt</h2>
          <p>No account is required. Use the reservation reference and private receipt access code provided with your booking.</p>
          <div className="reservations-receipt-assurance">
            <span className="reservations-receipt-assurance-icon" aria-hidden="true"><LucideIcon name="shield-check" size={18} /></span>
            <span>Private receipt access · No customer account required</span>
          </div>
        </div>

        <div className="reservations-receipt-fields">
          <div className="reservations-field">
            <label htmlFor="guest-receipt-number">Reservation ID</label>
            <div className="reservations-input-wrap">
              <LucideIcon name="file-text" size={18} />
              <input id="guest-receipt-number" type="text" required minLength={8} maxLength={128}
                value={receiptId} autoComplete="off" spellCheck={false}
                aria-describedby="guest-receipt-help"
                onChange={(event) => setReceiptId(event.target.value.trim())} />
            </div>
          </div>

          <div className="reservations-field">
            <label htmlFor="guest-receipt-access">Private receipt access code</label>
            <div className="reservations-input-wrap">
              <LucideIcon name="key" size={18} />
              <input id="guest-receipt-access" type="password" required minLength={16}
                value={receiptToken} autoComplete="off"
                aria-describedby="guest-receipt-help"
                onChange={(event) => setReceiptToken(event.target.value)} />
            </div>
          </div>

          <p className="booking-help reservations-receipt-help" id="guest-receipt-help">
            {guestSubmissionConfigured
              ? 'Enter the matching booking reference and private access code to view your receipt.'
              : 'Booking receipts are currently unavailable. Please try again later.'}
          </p>
          <button type="submit" className="button button-primary reservations-receipt-submit" disabled={!receiptDetailsValid}>
            Retrieve receipt <LucideIcon name="arrow-up-right" size={14} />
          </button>
        </div>
      </form>

    </section>
  );
}
