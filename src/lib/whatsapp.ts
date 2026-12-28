/**
 * WhatsApp Click-to-Chat utility
 * Formats Sri Lankan phone numbers and opens wa.me links with pre-filled message text.
 * Works seamlessly with WhatsApp Web or WhatsApp Desktop without requiring any paid API.
 */

export function sanitizeSriLankanPhoneNumber(phone: string): string {
  // Strip spaces, dashes, parentheses
  let cleaned = phone.replace(/[\s\-\(\)\+]/g, '');

  // Handle local formats: 0771234567 -> 94771234567
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    cleaned = '94' + cleaned.substring(1);
  } else if (!cleaned.startsWith('94') && cleaned.length === 9) {
    cleaned = '94' + cleaned;
  }
  return cleaned;
}

export function openWhatsAppChat(phoneNumber: string, message: string): void {
  const cleanPhone = sanitizeSriLankanPhoneNumber(phoneNumber);
  const encodedText = encodeURIComponent(message.trim());
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodedText}`;

  if (window.electronAPI) {
    window.electronAPI.openExternal(waUrl);
  } else {
    window.open(waUrl, '_blank');
  }
}

export function buildTemplateMessage(
  template: string,
  variables: Record<string, string | number>
): string {
  let result = template;
  for (const [key, val] of Object.entries(variables)) {
    const placeholder = new RegExp(`\\{${key}\\}`, 'g');
    result = result.replace(placeholder, String(val ?? ''));
  }
  return result;
}

