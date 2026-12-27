export interface AwarenessCard {
  id: string;
  tagEn: string;
  tagHi: string;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  ruleEn: string;
  ruleHi: string;
}

export const AWARENESS_CARDS: AwarenessCard[] = [
  {
    id: 'card-digital-arrest',
    tagEn: 'High Alert Pattern',
    tagHi: 'गंभीर चेतावनी',
    titleEn: 'There Is No Such Thing as "Digital Arrest"',
    titleHi: '"डिजिटल अरेस्ट" जैसी कोई कानूनी प्रक्रिया नहीं होती',
    summaryEn:
      'Scammers pose as CBI, Police, NCB, or Customs over video calls, forbid you from talking to family, and demand money into a "safe account".',
    summaryHi:
      'ठग वीडियो कॉल पर CBI, पुलिस या कस्टम्स बनकर परिवार से बात करने से मना करते हैं और "सेफ अकाउंट" में पैसे ट्रांसफर करवाते हैं।',
    ruleEn: 'Golden Rule: Real law enforcement never arrests or clears cases over video calls or UPI.',
    ruleHi: 'सुनहरा नियम: असली पुलिस कभी वीडियो कॉल पर गिरफ्तारी नहीं करती और न ही पैसे मांगती है।',
  },
  {
    id: 'card-qr-pin',
    tagEn: 'UPI Safety',
    tagHi: 'UPI सुरक्षा',
    titleEn: 'Never Scan a QR or Enter PIN to Receive Money',
    titleHi: 'पैसे पाने के लिए कभी QR स्कैन या PIN न डालें',
    summaryEn:
      'Fake buyers and fake customer-care agents send QR codes or collect requests claiming you must approve with your PIN to get a refund.',
    summaryHi:
      'नकली खरीदार या रिफंड एजेंट QR कोड भेजकर कहते हैं कि पैसे पाने के लिए PIN डालें।',
    ruleEn: 'Golden Rule: UPI PIN is ONLY for sending money out of your bank account.',
    ruleHi: 'सुनहरा नियम: UPI PIN सिर्फ खाते से पैसे भेजने के लिए होता है, पाने के लिए नहीं।',
  },
  {
    id: 'card-screen-share',
    tagEn: 'Device Security',
    tagHi: 'फोन सुरक्षा',
    titleEn: 'Never Install Screen-Sharing Apps for Strangers',
    titleHi: 'अनजान लोगों के कहने पर स्क्रीन-शेयरिंग ऐप न डालें',
    summaryEn:
      'If a caller tells you to install AnyDesk, TeamViewer, QuickSupport, or an unknown APK file, they can see your OTPs and control your phone.',
    summaryHi:
      'यदि कोई AnyDesk, TeamViewer या अनजान APK इंस्टॉल करने को कहे, तो वह आपके OTP देख सकता है और फोन चला सकता है।',
    ruleEn: 'Golden Rule: Hang up immediately if someone asks to view your screen.',
    ruleHi: 'सुनहरा नियम: कोई स्क्रीन शेयर करने को कहे तो तुरंत फोन काट दें।',
  },
  {
    id: 'card-voice-clone',
    tagEn: 'Family Verification',
    tagHi: 'परिवार सुरक्षा',
    titleEn: 'Verify Urgent Calls With Your Family Safe Word',
    titleHi: 'आपातकालीन कॉल की जांच Family Safe Word से करें',
    summaryEn:
      'Scammers use spoofed numbers or AI-cloned voices pretending a relative is hospitalized or arrested and needs cash right away.',
    summaryHi:
      'ठग रिश्तेदार की नकली आवाज बनाकर अस्पताल या एक्सीडेंट के नाम पर तुरंत पैसे मांग सकते हैं।',
    ruleEn: 'Golden Rule: Hang up, ask your Safe Word, and call their saved number directly.',
    ruleHi: 'सुनहरा नियम: कॉल काटें, अपने सेव किए नंबर पर वापस फोन करें और Family Safe Word पूछें।',
  },
  {
    id: 'card-golden-hour',
    tagEn: 'Emergency Action',
    tagHi: 'आपातकालीन कदम',
    titleEn: 'Already Paid a Scammer? Act Within Minutes',
    titleHi: 'पैसे चले गए? शुरुआती मिनट सबसे कीमती हैं',
    summaryEn:
      'Immediate reporting helps banks freeze fraudulent transfers before scammers withdraw them.',
    summaryHi:
      'तुरंत शिकायत करने से बैंक ठगों के पैसे निकालने से पहले ही खाते को फ्रीज़ कर सकते हैं।',
    ruleEn: 'Golden Rule: Call your bank, dial 1930, and file at cybercrime.gov.in.',
    ruleHi: 'सुनहरा नियम: तुरंत अपने बैंक और 1930 पर कॉल करें और cybercrime.gov.in पर दर्ज करें।',
  },
];
