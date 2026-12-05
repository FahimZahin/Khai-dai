const qr = new URLSearchParams(location.search).get("tableToken")?.trim();

function currentBooking(): string {
  if (qr) {
    sessionStorage.removeItem("khaiMenuBooking");
    return "";
  }

  try {
    const booking = JSON.parse(sessionStorage.getItem("khaiMenuBooking") || "null");
    if (booking?.endsAt > Date.now() && /^KR[0-9a-f]{28}$/.test(booking.reference)) {
      return booking.reference;
    }
  } catch {
    // Discard incomplete session data.
  }

  sessionStorage.removeItem("khaiMenuBooking");
  return "";
}

export const bookingReference = currentBooking();
export const tableToken = qr || (bookingReference ? "receipt:" + bookingReference : "");
