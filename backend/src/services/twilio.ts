import twilio from 'twilio';

export async function sendSMSAlert(to: string, body: string): Promise<void> {
    const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = process.env;
    if (!sid || !token || !from) {
        throw new Error('SMS unavailable: Twilio credentials are not configured');
    }
    const client = twilio(sid, token);
    await client.messages.create({ from, to, body });
    console.log('SafeLink SMS provider accepted the message');
}

export async function sendEmergencySMS(
    userName: string,
    latitude: number,
    longitude: number,
    message: string
): Promise<void> {
    const emergencyNumber = process.env.ADMIN_EMERGENCY_NUMBER;
    if (!emergencyNumber) throw new Error('ADMIN_EMERGENCY_NUMBER not configured');
    const mapsLink = `https://maps.google.com/?q=${latitude},${longitude}`;
    const body = `SafeLink EMERGENCY ALERT\nUser: ${userName}\nMsg: ${message}\nLocation: ${mapsLink}`;
    await sendSMSAlert(emergencyNumber, body);
}
