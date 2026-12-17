import { ExpiryBucket, MessageLanguage, MessageTemplateId, WhatsAppTemplate } from '../types/crm';

export function isPolicyRecordExpired(
  bucket?: ExpiryBucket | null,
  daysRemaining?: number | null
): boolean {
  if (bucket === 'expired') return true;
  if (typeof daysRemaining === 'number' && Number.isFinite(daysRemaining) && daysRemaining < 0) {
    return true;
  }
  return false;
}

export function getPolicyWhatsAppTemplateId(
  policyType: 'motor' | 'health' | 'life' | 'term' | 'other',
  expired: boolean
): MessageTemplateId {
  if (policyType === 'motor') return expired ? 'motor_expired' : 'motor_renewal';
  if (policyType === 'health') return expired ? 'health_expired' : 'health_renewal';
  if (policyType === 'life') return expired ? 'life_expired' : 'life_premium';
  if (policyType === 'term') return expired ? 'term_expired' : 'term_premium';
  return expired ? 'term_expired' : 'policy_expiry';
}

export interface NormalizedMobileResult {
  valid: boolean;
  raw: string;
  digits10: string;
  e164: string; // +919876543210
  waNumber: string; // 919876543210
  display: string; // +91 98765 43210
  error?: string;
}

export interface WhatsAppVariables {
  CustomerName?: string;
  MobileNumber?: string;
  VehicleNumber?: string;
  PolicyNumber?: string;
  InsuranceCompany?: string;
  ExpiryDate?: string;
  DueDate?: string;
  GraceDate?: string;
  PremiumAmount?: string;
  ClaimID?: string;
  ClaimStatus?: string;
  PendingDocuments?: string;
  NextFollowUpDate?: string;
  VehicleOrHospital?: string;
  TrackingLink?: string;
  ClaimRemarks?: string;
  ApprovedAmount?: string;
  PaymentLink?: string;
  ProductName?: string;
  CallbackDate?: string;
  CallbackTime?: string;
  ShortNote?: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: 'motor_renewal',
    title: 'Motor Insurance Renewal Reminder',
    category: 'Motor',
    body: {
      en: '🚗 *MOTOR INSURANCE RENEWAL REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nGreetings from *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_ 🌿\n\nYour vehicle insurance policy is coming up for renewal:\n\n🚘 *Vehicle No:* {{VehicleNumber}}\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n📅 *Expiry Date:* *{{ExpiryDate}}*\n💰 *Renewal Premium:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n✅ Renew before expiry to avoid vehicle inspection & protect your *No-Claim Bonus (NCB)*.\n\n📞 Call / Reply here: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* | https://policyguruji.com',
      hi: '🚗 *मोटर इंश्योरेंस रिन्यूअल रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) की ओर से सादर नमस्कार 🌿\n\nआपके वाहन की मोटर बीमा पॉलिसी का नवीनीकरण निकट है:\n\n🚘 *वाहन नंबर:* {{VehicleNumber}}\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n📅 *समाप्ति तिथि:* *{{ExpiryDate}}*\n💰 *नवीनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n✅ समय पर रिन्यू कर *नो-क्लेम बोनस (NCB)* सुरक्षित रखें और वाहन इंस्पेक्शन से बचें।\n\n📞 तुरंत सहायता हेतु रिप्लाई करें या कॉल करें: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* | https://policyguruji.com',
      mr: '🚗 *मोटार विमा नूतनीकरण स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) कडून हार्दिक शुभेच्छा 🌿\n\nतुमच्या वाहनाच्या मोटार विमा पॉलिसीचे नूतनीकरण जवळ आले आहे:\n\n🚘 *वाहन क्रमांक:* {{VehicleNumber}}\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n📅 *अंतिम तारीख:* *{{ExpiryDate}}*\n💰 *नूतनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n✅ वेळेवर नूतनीकरण करून *नो-क्लेम बोनस (NCB)* सुरक्षित ठेवा व वाहन तपासणी टाळा.\n\n📞 त्वरित नूतनीकरणासाठी येथे उत्तर द्या किंवा कॉल करा: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* | https://policyguruji.com',
    },
  },
  {
    id: 'motor_expired',
    title: 'Motor Insurance EXPIRED — Urgent Renewal',
    category: 'Motor',
    body: {
      en: '🚨 *URGENT: MOTOR INSURANCE EXPIRED!*\n\n🙏 Namaste *{{CustomerName}}*,\nYour vehicle insurance policy has *EXPIRED* on *{{ExpiryDate}}* and your vehicle is currently *UNINSURED*:\n\n🚘 *Vehicle No:* {{VehicleNumber}}\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n📅 *Expired On:* *{{ExpiryDate}}*\n💰 *Renewal Premium:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *Why renew IMMEDIATELY today?*\n• Driving without valid insurance attracts heavy *RTO challan (₹2,000–₹4,000)* & zero accident/theft cover.\n• Quick renewal helps complete easy *video inspection* & saves your *No-Claim Bonus (NCB)* before it lapses.\n\n📞 *CALL US IMMEDIATELY for instant policy activation:* *+91 7588191875*\n💬 Or reply *RENEW* right now for fastest support.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🚨 *अति आवश्यक: मोटर इंश्योरेंस एक्सपायर हो चुका है!*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके वाहन की मोटर बीमा पॉलिसी *{{ExpiryDate}}* को *समाप्त (Expire)* हो चुकी है और आपका वाहन अभी *बिना बीमा के* है:\n\n🚘 *वाहन नंबर:* {{VehicleNumber}}\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n📅 *समाप्ति तिथि:* *{{ExpiryDate}}*\n💰 *नवीनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *आज ही तुरंत रिन्यू क्यों करें?*\n• बिना वैध बीमा के वाहन चलाना गैर-कानूनी है (*₹2,000–₹4,000 RTO चालान*) और दुर्घटना/चोरी पर कोई क्लेम नहीं मिलेगा।\n• तुरंत रिन्यू करने से आसान *वीडियो इंस्पेक्शन* व आपका *नो-क्लेम बोनस (NCB)* बच सकता है।\n\n📞 *पॉलिसी तुरंत चालू करवाने के लिए अभी कॉल करें:* *+91 7588191875*\n💬 या तुरंत *RENEW* लिखकर रिप्लाई करें।\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🚨 *अत्यंत महत्त्वाचे: तुमचा मोटार विमा एक्सपायर झाला आहे!*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या वाहनाची मोटार विमा पॉलिसी *{{ExpiryDate}}* रोजी *एक्सपायर (बंद)* झाली असून सध्या तुमच्या वाहनावर *विमा संरक्षण नाही*:\n\n🚘 *वाहन क्रमांक:* {{VehicleNumber}}\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n📅 *एक्सपायरी तारीख:* *{{ExpiryDate}}*\n💰 *अंदाजित प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *आजच तात्काळ रिन्यू का करावे?*\n• विम्याशिवाय वाहन चालवणे कायदेशीर गुन्हा आहे (*₹2,000 ते ₹4,000 RTO दंड*) व अपघात/चोरी झाल्यास क्लेम मिळणार नाही.\n• वेळेत रिन्यू केल्यास सोपी *व्हिडिओ तपासणी* व तुमचा *नो-क्लेम बोनस (NCB)* वाचवता येतो.\n\n📞 *पॉलिसी तात्काळ चालू करण्यासाठी आत्ताच कॉल करा:* *+91 7588191875*\n💬 किंवा लगेच *RENEW* असा मेसेज पाठवा.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'health_renewal',
    title: 'Health Insurance Renewal Reminder',
    category: 'Health',
    body: {
      en: '🏥 *HEALTH INSURANCE RENEWAL REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nYour family\'s health protection policy is due for renewal:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n📅 *Expiry Date:* *{{ExpiryDate}}*\n💰 *Renewal Premium:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n💚 *Why renew on time?*\n• Uninterrupted *Cashless Hospitalization* cover\n• Preserves *Waiting Period* credits & *No-Claim Bonus*\n\n📞 For instant renewal assistance, reply here or call *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🏥 *हेल्थ इंश्योरेंस रिन्यूअल रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके परिवार की स्वास्थ्य बीमा पॉलिसी के नवीनीकरण की तिथि निकट है:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n📅 *समाप्ति तिथि:* *{{ExpiryDate}}*\n💰 *नवीनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n💚 *समय पर रिन्यू करने के लाभ:*\n• निरंतर *कैशलेस हॉस्पिटलाइजेशन* सुरक्षा\n• *वेटिंग पीरियड* व *नो-क्लेम बोनस* सुरक्षित\n\n📞 तुरंत सहायता हेतु रिप्लाई करें या कॉल करें: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🏥 *आरोग्य विमा नूतनीकरण स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या कुटुंबाच्या आरोग्य विमा पॉलिसीच्या नूतनीकरणाची तारीख जवळ आली आहे:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n📅 *अंतिम तारीख:* *{{ExpiryDate}}*\n💰 *नूतनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n💚 *वेळेवर नूतनीकरण का आवश्यक आहे?*\n• अखंडित *कॅशलेस हॉस्पिटलायझेशन* संरक्षण\n• *वेटिंग पिरियड* व *नो-क्लेम बोनस* अबाधित राहतो\n\n📞 त्वरित मदतीसाठी येथे मेसेज करा किंवा कॉल करा: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'health_expired',
    title: 'Health Insurance EXPIRED — Urgent Grace Revival',
    category: 'Health',
    body: {
      en: '🚨 *URGENT: HEALTH INSURANCE EXPIRED!*\n\n🙏 Namaste *{{CustomerName}}*,\nYour family\'s Health Insurance policy *EXPIRED* on *{{ExpiryDate}}*:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n📅 *Expired On:* *{{ExpiryDate}}*\n💰 *Renewal Premium:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *CRITICAL ALERT FOR YOUR FAMILY:*\n• *Cashless Hospitalization & Medical Claim cover is currently INACTIVE* during the expired/grace period.\n• Renew *IMMEDIATELY within the Grace Period* to save your earned *Waiting Period credits & No-Claim Bonus* — once grace ends, the policy lapses permanently!\n\n📞 *Please CALL US IMMEDIATELY today to restore cover:* *+91 7588191875*\n💬 Or reply *RENEW* right now for priority assistance.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🚨 *अति आवश्यक: आपकी हेल्थ इंश्योरेंस पॉलिसी एक्सपायर हो चुकी है!*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके परिवार की स्वास्थ्य बीमा पॉलिसी *{{ExpiryDate}}* को *समाप्त (Expire)* हो चुकी है:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n📅 *समाप्ति तिथि:* *{{ExpiryDate}}*\n💰 *नवीनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *कृपया तुरंत ध्यान दें:*\n• पॉलिसी एक्सपायर होने के कारण *कैशलेस हॉस्पिटलाइजेशन और क्लेम सुरक्षा अभी बंद* है।\n• *ग्रेस पीरियड (Grace Period)* खत्म होने से पहले तुरंत रिन्यू करें ताकि आपका *वेटिंग पीरियड व नो-क्लेम बोनस* सुरक्षित रह सके — देरी होने पर पॉलिसी स्थायी रूप से बंद हो सकती है!\n\n📞 *परिवार का हेल्थ कवर आज ही पुनः चालू करने हेतु तुरंत कॉल करें:* *+91 7588191875*\n💬 या तुरंत *RENEW* लिखकर रिप्लाई करें।\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🚨 *अत्यंत महत्त्वाचे: तुमची आरोग्य विमा पॉलिसी एक्सपायर झाली आहे!*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या कुटुंबाची आरोग्य विमा पॉलिसी *{{ExpiryDate}}* रोजी *एक्सपायर (बंद)* झाली आहे:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n📅 *एक्सपायरी तारीख:* *{{ExpiryDate}}*\n💰 *नूतनीकरण प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚠️ *कृपया तात्काळ लक्ष द्या:*\n• पॉलिसी एक्सपायर झाल्यामुळे *कॅशलेस हॉस्पिटलायझेशन व मेडिकल क्लेम संरक्षण सध्या बंद* आहे.\n• *ग्रेस पिरियड (Grace Period)* संपण्यापूर्वी आजच रिन्यू केल्यास तुमचे *वेटिंग पिरियड क्रेडिट्स आणि नो-क्लेम बोनस* वाचतील — उशीर झाल्यास पॉलिसी कायमची बंद होऊन नवीन पॉलिसी घ्यावी लागू शकते!\n\n📞 *कुटुंबाचे आरोग्य संरक्षण आजच पुन्हा सुरू करण्यासाठी आत्ताच कॉल करा:* *+91 7588191875*\n💬 किंवा लगेच *RENEW* असा रिप्लाय द्या.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'life_premium',
    title: 'Life Insurance Premium Reminder',
    category: 'Life',
    body: {
      en: '🛡️ *LIFE INSURANCE PREMIUM REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nGentle reminder from *PolicyGuruji Insurance* regarding your Life Insurance premium:\n\n📄 *Policy No:* {{PolicyNumber}}\n💰 *Premium Amount:* *{{PremiumAmount}}*\n📅 *Due Date:* *{{DueDate}}*\n⏳ *Grace Date:* *{{GraceDate}}*\n{{PaymentLink}}\n\n✨ Please pay before the grace date to keep all policy benefits, bonuses & life cover *100% active*.\n\n📞 Need payment assistance? Call *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🛡️ *जीवन बीमा प्रीमियम रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* की ओर से आपकी जीवन बीमा पॉलिसी के प्रीमियम का स्मरणपत्र:\n\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n💰 *प्रीमियम राशि:* *{{PremiumAmount}}*\n📅 *देय तिथि (Due Date):* *{{DueDate}}*\n⏳ *ग्रेस तिथि (Grace Date):* *{{GraceDate}}*\n{{PaymentLink}}\n\n✨ पॉलिसी के सभी लाभ, बोनस व जीवन सुरक्षा *निरंतर जारी रखने हेतु* ग्रेस तिथि से पहले भुगतान करें।\n\n📞 सहायता के लिए कॉल करें: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🛡️ *जीवन विमा प्रीमियम स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* कडून तुमच्या जीवन विमा पॉलिसीच्या प्रीमियमचे स्मरणपत्र:\n\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n💰 *प्रीमियम रक्कम:* *{{PremiumAmount}}*\n📅 *देय तारीख (Due Date):* *{{DueDate}}*\n⏳ *ग्रेस तारीख (Grace Date):* *{{GraceDate}}*\n{{PaymentLink}}\n\n✨ पॉलिसीचे सर्व लाभ, बोनस आणि संरक्षण *अखंड सुरू राहण्यासाठी* कृपया ग्रेस तारखेपूर्वी भरणा करा.\n\n📞 मदतीसाठी संपर्क साधा: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'life_expired',
    title: 'Life Insurance OVERDUE / Lapsed — Urgent Revival',
    category: 'Life',
    body: {
      en: '🚨 *URGENT: LIFE INSURANCE PREMIUM OVERDUE / LAPSE ALERT!*\n\n🙏 Namaste *{{CustomerName}}*,\nYour Life Insurance premium due on *{{DueDate}}* is *OVERDUE* and your policy is at risk of lapsing / has lapsed:\n\n📄 *Policy No:* {{PolicyNumber}}\n💰 *Overdue Premium:* *{{PremiumAmount}}*\n📅 *Due Date:* *{{DueDate}}*\n⏳ *Grace Date:* *{{GraceDate}}*\n{{PaymentLink}}\n\n⚠️ *Why act IMMEDIATELY?*\n• Unpaid overdue premiums can *stop your Life Risk Cover & Bonus accumulation*.\n• Delay past grace period may attract *late interest, medical tests, or revival formalities*.\n\n📞 *CALL US IMMEDIATELY for quick payment / revival help:* *+91 7588191875*\n💬 Or reply *CALL ME* and we will assist you right away.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🚨 *अति आवश्यक: जीवन बीमा प्रीमियम बकाया (Overdue / Lapse Alert)!*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी जीवन बीमा पॉलिसी का *{{DueDate}}* को देय प्रीमियम *बकाया (Overdue)* है और पॉलिसी *बंद / लैप्स* होने की स्थिति में है:\n\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n💰 *बकाया प्रीमियम:* *{{PremiumAmount}}*\n📅 *देय तिथि (Due Date):* *{{DueDate}}*\n⏳ *ग्रेस तिथि (Grace Date):* *{{GraceDate}}*\n{{PaymentLink}}\n\n⚠️ *तुरंत भुगतान क्यों ज़रूरी है?*\n• समय पर भुगतान न होने से *जीवन सुरक्षा (Risk Cover) व बोनस लाभ* प्रभावित हो सकते हैं।\n• अधिक देरी होने पर *लेट फीस, मेडिकल जांच व पॉलिसी रिवाइवल* की प्रक्रिया लग सकती है।\n\n📞 *पॉलिसी तुरंत पुनः सक्रिय करने हेतु अभी कॉल करें:* *+91 7588191875*\n💬 या तुरंत *CALL ME* लिखकर भेजें।\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🚨 *अत्यंत महत्त्वाचे: जीवन विमा प्रीमियम थकीत / पॉलिसी लॅप्स अलर्ट!*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या जीवन विमा पॉलिसीचा *{{DueDate}}* चा प्रीमियम *थकीत (Overdue)* असून पॉलिसी *बंद / लॅप्स* होण्याच्या स्थितीत आहे:\n\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n💰 *थकीत प्रीमियम:* *{{PremiumAmount}}*\n📅 *देय तारीख (Due Date):* *{{DueDate}}*\n⏳ *ग्रेस तारीख (Grace Date):* *{{GraceDate}}*\n{{PaymentLink}}\n\n⚠️ *तात्काळ भरणा का आवश्यक आहे?*\n• प्रीमियम थकीत राहिल्यास तुमचे *जीवन संरक्षण (Risk Cover) व बोनस लाभ* बंद होऊ शकतात.\n• अधिक उशीर झाल्यास *लेट फी, मेडिकल तपासणी व पॉलिसी रिवायव्हल* प्रक्रिया लागू शकते.\n\n📞 *पॉलिसी आजच पुन्हा सक्रिय करण्यासाठी आत्ताच कॉल करा:* *+91 7588191875*\n💬 किंवा लगेच *CALL ME* असा रिप्लाय द्या.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'term_premium',
    title: 'Term Insurance Premium Reminder',
    category: 'Term',
    body: {
      en: '🔒 *TERM INSURANCE PREMIUM REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nYour Term Life protection policy premium is due soon:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n💰 *Premium Amount:* *{{PremiumAmount}}*\n📅 *Due Date:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n🛡️ Keep your family\'s financial safety net *active without any break*.\n\n📞 Call *+91 7588191875* for quick assistance.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🔒 *टर्म इंश्योरेंस प्रीमियम रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी टर्म इंश्योरेंस पॉलिसी का प्रीमियम भुगतान देय है:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n💰 *प्रीमियम राशि:* *{{PremiumAmount}}*\n📅 *देय तिथि:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n🛡️ अपने परिवार का आर्थिक सुरक्षा कवच *बिना किसी रुकावट के सुरक्षित रखें*।\n\n📞 सहायता के लिए कॉल करें: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🔒 *टर्म इन्शुरन्स प्रीमियम स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या टर्म इन्शुरन्स पॉलिसीचा प्रीमियम भरण्याची तारीख जवळ आली आहे:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n💰 *प्रीमियम रक्कम:* *{{PremiumAmount}}*\n📅 *देय तारीख:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n🛡️ तुमच्या कुटुंबाचे आर्थिक सुरक्षा कवच *अबाधित ठेवण्यासाठी* वेळेवर प्रीमियम भरा.\n\n📞 मदतीसाठी कॉल करा: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'term_expired',
    title: 'Term Insurance EXPIRED / Overdue — Urgent Revival',
    category: 'Term',
    body: {
      en: '🚨 *URGENT: TERM INSURANCE PREMIUM OVERDUE / EXPIRED!*\n\n🙏 Namaste *{{CustomerName}}*,\nYour Term Life Insurance policy premium due on *{{ExpiryDate}}* is *OVERDUE*:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n💰 *Overdue Premium:* *{{PremiumAmount}}*\n📅 *Due / Expiry Date:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n⚠️ *Don\'t risk your family\'s high-value Term Cover!* Renew immediately to avoid policy lapse, higher age-based premiums, or fresh medical tests.\n\n📞 *CALL US IMMEDIATELY to reactivate:* *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🚨 *अति आवश्यक: टर्म इंश्योरेंस प्रीमियम बकाया / एक्सपायर अलर्ट!*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी टर्म इंश्योरेंस पॉलिसी का *{{ExpiryDate}}* को देय प्रीमियम *बकाया (Overdue)* है:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n💰 *बकाया प्रीमियम:* *{{PremiumAmount}}*\n📅 *देय तिथि:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n⚠️ *अपने परिवार का महत्वपूर्ण टर्म सुरक्षा कवच बंद न होने दें!* पॉलिसी लैप्स व दोबारा मेडिकल जांच से बचने के लिए आज ही भुगतान करें।\n\n📞 *तुरंत सहायता हेतु अभी कॉल करें:* *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🚨 *अत्यंत महत्त्वाचे: टर्म इन्शुरन्स पॉलिसी थकीत / एक्सपायर अलर्ट!*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या टर्म इन्शुरन्स पॉलिसीचा *{{ExpiryDate}}* चा प्रीमियम *थकीत (Overdue)* आहे:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n💰 *थकीत प्रीमियम:* *{{PremiumAmount}}*\n📅 *देय तारीख:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n⚠️ *तुमच्या कुटुंबाचे महत्त्वाचे टर्म संरक्षण बंद होऊ देऊ नका!* पॉलिसी लॅप्स होणे व पुन्हा मेडिकल तपासणी टाळण्यासाठी आजच भरणा करा.\n\n📞 *तात्काळ मदतीसाठी आत्ताच कॉल करा:* *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'policy_expiry',
    title: 'Policy Expiry Reminder',
    category: 'General',
    body: {
      en: '⏰ *POLICY EXPIRY REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nThis is a friendly reminder that your insurance policy is expiring soon:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n📅 *Expiry Date:* *{{ExpiryDate}}*\n💰 *Premium:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚡ Reply here for a *hassle-free instant renewal* or call *+91 7588191875*.\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '⏰ *पॉलिसी समाप्ति रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी बीमा पॉलिसी शीघ्र समाप्त होने जा रही है:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n📅 *समाप्ति तिथि:* *{{ExpiryDate}}*\n💰 *प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚡ *आसान व तुरंत नवीनीकरण* के लिए यहाँ रिप्लाई करें या कॉल करें: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '⏰ *पॉलिसी मुदत समाप्ती स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमची विमा पॉलिसी लवकरच समाप्त होत आहे:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n📅 *अंतिम तारीख:* *{{ExpiryDate}}*\n💰 *प्रीमियम:* *{{PremiumAmount}}*\n{{PaymentLink}}\n\n⚡ *सोप्या व त्वरित नूतनीकरणासाठी* येथे उत्तर द्या किंवा कॉल करा: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'motor_claim_status',
    title: 'Motor Claim Live Status Update',
    category: 'Claim',
    body: {
      en: '🚗 *MOTOR CLAIM STATUS UPDATE*\n\n🙏 Namaste *{{CustomerName}}*,\nHere is the latest update on your Motor Insurance claim:\n\n🔖 *Claim ID:* *{{ClaimID}}*\n🚘 *Vehicle / Garage:* {{VehicleOrHospital}}\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n✅ *Current Status:* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 Claim Helpdesk: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🚗 *मोटर क्लेम लाइव स्टेटस अपडेट*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके मोटर बीमा क्लेम की ताज़ा स्थिति नीचे दी गई है:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n🚘 *वाहन / गैरेज:* {{VehicleOrHospital}}\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n✅ *वर्तमान स्थिति (Status):* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 क्लेम सहायता डेस्क: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🚗 *मोटार क्लेम लाईव्ह स्टेटस अपडेट*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या मोटार विमा क्लेमची सद्यस्थिती खालीलप्रमाणे आहे:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n🚘 *वाहन / गॅरेज:* {{VehicleOrHospital}}\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n✅ *सद्यस्थिती (Status):* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 क्लेम मदत केंद्र: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'health_claim_status',
    title: 'Health Claim Live Status Update',
    category: 'Claim',
    body: {
      en: '🏥 *HEALTH CLAIM STATUS UPDATE*\n\n🙏 Namaste *{{CustomerName}}*,\nHere is the latest update on your Health Insurance claim:\n\n🔖 *Claim ID:* *{{ClaimID}}*\n🏥 *Patient / Hospital:* {{VehicleOrHospital}}\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n✅ *Current Status:* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 Health Claim Desk: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '🏥 *हेल्थ क्लेम लाइव स्टेटस अपडेट*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके हेल्थ बीमा क्लेम की ताज़ा स्थिति नीचे दी गई है:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n🏥 *मरीज़ / हॉस्पिटल:* {{VehicleOrHospital}}\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n✅ *वर्तमान स्थिति (Status):* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 हेल्थ क्लेम सहायता: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '🏥 *हेल्थ क्लेम लाईव्ह स्टेटस अपडेट*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या आरोग्य विमा क्लेमची सद्यस्थिती खालीलप्रमाणे आहे:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n🏥 *पेशंट / हॉस्पिटल:* {{VehicleOrHospital}}\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n✅ *सद्यस्थिती (Status):* *{{ClaimStatus}}*\n{{ApprovedAmount}}\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{ClaimRemarks}}\n{{TrackingLink}}\n\n📞 हेल्थ क्लेम सपोर्ट: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'claim_followup',
    title: 'Claim Status Follow-up',
    category: 'Claim',
    body: {
      en: '📋 *CLAIM STATUS UPDATE*\n\n🙏 Namaste *{{CustomerName}}*,\nHere is an update on your ongoing insurance claim:\n\n🔖 *Claim ID:* *{{ClaimID}}*\n📄 *Policy No:* {{PolicyNumber}}\n🏢 *Insurer:* {{InsuranceCompany}}\n✅ *Current Status:* *{{ClaimStatus}}*\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{TrackingLink}}\n\n🤝 We are actively following up with the *insurer / surveyor* for fast approval & settlement.\n📎 Kindly share any pending documents right here so we can expedite your claim.\n\n📞 Claim Support Desk: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '📋 *क्लेम स्टेटस अपडेट*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपके बीमा क्लेम के संबंध में महत्वपूर्ण अपडेट:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n✅ *वर्तमान स्थिति:* *{{ClaimStatus}}*\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{TrackingLink}}\n\n🤝 शीघ्र निपटारे हेतु हम *बीमा कंपनी / सर्वेयर* के साथ लगातार संपर्क में हैं।\n📎 यदि कोई दस्तावेज़ लंबित है तो कृपया यहीं भेजें ताकि प्रक्रिया और तेज़ हो सके।\n\n📞 क्लेम सहायता: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '📋 *क्लेम स्टेटस अपडेट*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या विमा क्लेम संदर्भात महत्त्वाचे अपडेट:\n\n🔖 *क्लेम ID:* *{{ClaimID}}*\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n✅ *सद्यस्थिती:* *{{ClaimStatus}}*\n{{PendingDocuments}}\n{{NextFollowUpDate}}\n{{TrackingLink}}\n\n🤝 लवकर सेटलमेंटसाठी आम्ही *विमा कंपनी / सर्वेयर* यांच्यासोबत सातत्याने पाठपुरावा करत आहोत.\n📎 काही प्रलंबित कागदपत्रे असल्यास कृपया येथे पाठवा जेणेकरून प्रक्रिया वेगाने पूर्ण होईल.\n\n📞 क्लेम सपोर्ट: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'kyc_pending',
    title: 'Pending KYC Documents',
    category: 'KYC',
    body: {
      en: '📑 *KYC VERIFICATION REQUEST*\n\n🙏 Namaste *{{CustomerName}}*,\nAs per *IRDAI KYC guidelines*, kindly share your pending documents to keep your policy records verified:\n\n✅ *PAN Card*\n✅ *Aadhaar Card*\n✅ *Vehicle RC Copy* _(if Motor Policy)_\n\n🛡️ Verified KYC ensures *zero delay* during renewals & claim settlements.\n\n📲 You can safely reply with clear photos right here.\n📞 Helpdesk: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      hi: '📑 *केवाईसी (KYC) दस्तावेज़ अनुरोध*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\n*IRDAI केवाईसी नियमों* के अनुसार अपनी पॉलिसी को सत्यापित रखने हेतु कृपया निम्न लंबित दस्तावेज़ साझा करें:\n\n✅ *पैन कार्ड (PAN)*\n✅ *आधार कार्ड (Aadhaar)*\n✅ *वाहन RC कॉपी* _(मोटर पॉलिसी होने पर)_\n\n🛡️ पूर्ण केवाईसी से रिन्यूअल व *क्लेम सेटलमेंट में कोई देरी नहीं होती*।\n\n📲 कृपया साफ़ फोटो यहीं रिप्लाई करें।\n📞 सहायता: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
      mr: '📑 *केवायसी (KYC) कागदपत्रे विनंती*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\n*IRDAI केवायसी नियमांनुसार* तुमची पॉलिसी अद्ययावत ठेवण्यासाठी कृपया खालील प्रलंबित कागदपत्रे पाठवा:\n\n✅ *पॅन कार्ड (PAN)*\n✅ *आधार कार्ड (Aadhaar)*\n✅ *वाहन RC कॉपी* _(मोटार पॉलिसी असल्यास)_\n\n🛡️ पूर्ण केवायसीमुळे नूतनीकरण व *क्लेम सेटलमेंट सुरळीत व जलद होते*.\n\n📲 कृपया स्पष्ट फोटो येथेच पाठवा.\n📞 मदतीसाठी: *+91 7588191875*\n🌿 *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_',
    },
  },
  {
    id: 'policy_issued',
    title: 'Policy Issued Confirmation',
    category: 'General',
    body: {
      en: '🎉 *CONGRATULATIONS! POLICY ISSUED* ✅\n\n🙏 Namaste *{{CustomerName}}*,\nYour insurance policy has been *issued successfully*!\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* *{{PolicyNumber}}*\n\n💚 Thank you for trusting *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_ 🌿\n📌 Please save our number *+91 7588191875* for *24×7 claim & policy support*.\n\n🌐 https://policyguruji.com',
      hi: '🎉 *बधाई हो! आपकी पॉलिसी जारी हो गई है* ✅\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी बीमा पॉलिसी *सफलतापूर्वक जारी* कर दी गई है!\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* *{{PolicyNumber}}*\n\n💚 *PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) पर विश्वास रखने के लिए हार्दिक धन्यवाद 🌿\n📌 *24×7 क्लेम व सर्विस सहायता* के लिए हमारा नंबर *+91 7588191875* सेव कर लें।\n\n🌐 https://policyguruji.com',
      mr: '🎉 *अभिनंदन! तुमची पॉलिसी जारी झाली आहे* ✅\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमची विमा पॉलिसी *यशस्वीरित्या जारी* झाली आहे!\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* *{{PolicyNumber}}*\n\n💚 *PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) वर विश्वास ठेवल्याबद्दल मनःपूर्वक धन्यवाद 🌿\n📌 *24×7 क्लेम व पॉलिसी सेवेसाठी* आमचा नंबर *+91 7588191875* सेव्ह करा.\n\n🌐 https://policyguruji.com',
    },
  },
  {
    id: 'payment_reminder',
    title: 'Payment Reminder',
    category: 'General',
    body: {
      en: '💳 *PREMIUM PAYMENT REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nFriendly reminder for your policy premium payment:\n\n🏢 *Insurer:* {{InsuranceCompany}}\n📄 *Policy No:* {{PolicyNumber}}\n💰 *Amount Payable:* *{{PremiumAmount}}*\n📅 *Due Date:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n📸 Once paid, kindly share the *payment receipt screenshot* here for instant policy copy dispatch.\n\n📞 Support: *+91 7588191875*\n🌿 *PolicyGuruji Insurance*',
      hi: '💳 *प्रीमियम भुगतान रिमाइंडर*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\nआपकी पॉलिसी के प्रीमियम भुगतान हेतु विनम्र स्मरणपत्र:\n\n🏢 *बीमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी नंबर:* {{PolicyNumber}}\n💰 *देय राशि:* *{{PremiumAmount}}*\n📅 *देय तिथि:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n📸 भुगतान के बाद कृपया *रसीद का स्क्रीनशॉट* यहीं भेजें ताकि हम तुरंत पॉलिसी कॉपी भेज सकें।\n\n📞 सहायता: *+91 7588191875*\n🌿 *PolicyGuruji Insurance*',
      mr: '💳 *प्रीमियम भरणा स्मरणपत्र*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\nतुमच्या पॉलिसीच्या प्रीमियम भरण्यासाठी विनम्र स्मरणपत्र:\n\n🏢 *विमा कंपनी:* {{InsuranceCompany}}\n📄 *पॉलिसी क्रमांक:* {{PolicyNumber}}\n💰 *देय रक्कम:* *{{PremiumAmount}}*\n📅 *देय तारीख:* *{{ExpiryDate}}*\n{{PaymentLink}}\n\n📸 भरणा केल्यानंतर कृपया *पावतीचा स्क्रीनशॉट* येथे पाठवा म्हणजे पॉलिसी कॉपी त्वरित पाठवता येईल.\n\n📞 मदत: *+91 7588191875*\n🌿 *PolicyGuruji Insurance*',
    },
  },
  {
    id: 'birthday_wishes',
    title: 'Birthday Wishes',
    category: 'General',
    body: {
      en: '🎂 *HAPPY BIRTHDAY, {{CustomerName}}!* 🎉💐\n\n✨ Wishing you a joyful year filled with *good health*, *happiness*, *prosperity*, and *complete peace of mind*! 🌟\n\n🎁 May every milestone ahead be bright and well-protected. 🎈✨\n\n🙏 Warm Regards,\n🌿 *Team PolicyGuruji Insurance*\n_Insurance Ki Sanjivani_\n📞 +91 7588191875 | 🌐 https://policyguruji.com',
      hi: '🎂 *जन्मदिन की हार्दिक शुभकामनाएँ, {{CustomerName}} जी!* 🎉💐\n\n✨ ईश्वर से प्रार्थना है कि आपका आने वाला वर्ष *उत्तम स्वास्थ्य*, *सुख-समृद्धि*, *सफलता* और *सुरक्षा* से परिपूर्ण रहे! 🌟\n\n🎁 आपको व आपके परिवार को ढेर सारी मंगलकामनाएँ। 🎈✨\n\n🙏 सादर शुभकामनाएँ,\n🌿 *टीम PolicyGuruji Insurance*\n_Insurance Ki Sanjivani_\n📞 +91 7588191875 | 🌐 https://policyguruji.com',
      mr: '🎂 *वाढदिवसाच्या मनःपूर्वक शुभेच्छा, {{CustomerName}} जी!* 🎉💐\n\n✨ तुम्हाला येणारे नववर्ष *उत्तम आरोग्य*, *आनंद*, *समृद्धी*, *यश* आणि *सुरक्षित आयुष्य* घेऊन येवो हीच सदिच्छा! 🌟\n\n🎁 तुमच्या सर्व मनोकामना पूर्ण होवोत हीच ईश्वरचरणी प्रार्थना. 🎈✨\n\n🙏 आपले नम्र,\n🌿 *टीम PolicyGuruji Insurance*\n_Insurance Ki Sanjivani_\n📞 +91 7588191875 | 🌐 https://policyguruji.com',
    },
  },
  {
    id: 'lead_callback',
    title: 'Lead Follow-up & Callback Reminder',
    category: 'Lead',
    body: {
      en: '📞 *SCHEDULED CALL REMINDER*\n\n🙏 Namaste *{{CustomerName}}*,\nGreetings from *PolicyGuruji Insurance* — _Insurance Ki Sanjivani_ 🌿\n\nThis is a quick reminder for our upcoming discussion:\n\n🛡️ *Plan / Product:* *{{ProductName}}*\n📅 *Date:* *{{CallbackDate}}*\n⏰ *Time:* *{{CallbackTime}}*\n{{ShortNote}}\n\n💬 Reply here if you\'d like to reschedule, or call us anytime on *+91 7588191875*.\n🌐 https://policyguruji.com',
      hi: '📞 *कॉल रिमाइंडर — PolicyGuruji*\n\n🙏 नमस्ते *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) की ओर से सादर नमस्कार 🌿\n\nहमारी निर्धारित चर्चा का यह एक विनम्र रिमाइंडर है:\n\n🛡️ *प्लान / सेवा:* *{{ProductName}}*\n📅 *दिनांक:* *{{CallbackDate}}*\n⏰ *समय:* *{{CallbackTime}}*\n{{ShortNote}}\n\n💬 यदि आप समय बदलना चाहते हैं तो यहीं रिप्लाई करें या कॉल करें: *+91 7588191875*\n🌐 https://policyguruji.com',
      mr: '📞 *कॉल रिमाइंडर — PolicyGuruji*\n\n🙏 नमस्कार *{{CustomerName}}* जी,\n*PolicyGuruji Insurance* (_Insurance Ki Sanjivani_) कडून सादर नमस्कार 🌿\n\nआपल्या ठरलेल्या संभाषणाचे हे विनम्र स्मरणपत्र:\n\n🛡️ *योजना / सेवा:* *{{ProductName}}*\n📅 *दिनांक:* *{{CallbackDate}}*\n⏰ *वेळ:* *{{CallbackTime}}*\n{{ShortNote}}\n\n💬 वेळ बदलायची असल्यास कृपया येथे मेसेज करा किंवा कॉल करा: *+91 7588191875*\n🌐 https://policyguruji.com',
    },
  },
];

/**
 * Normalizes any Indian mobile number into clean 10-digit, +91 E.164, and 91XXXXXXXXXX WhatsApp format.
 * Strips spaces, brackets, hyphens, dots, leading zeros, and prevents duplicate 91 country codes.
 */
export function normalizeIndianMobileNumber(raw?: string | null): NormalizedMobileResult {
  const input = String(raw ?? '').trim();
  if (!input) {
    return {
      valid: false,
      raw: input,
      digits10: '',
      e164: '',
      waNumber: '',
      display: 'No Mobile',
      error: 'Mobile number is missing for this customer.',
    };
  }

  // Extract digits only (removes +, spaces, brackets, hyphens, dots, invisible unicode chars)
  let digits = input.replace(/\D/g, '');

  // Strip international prefix 00 if present (e.g. 00919876543210)
  if (digits.startsWith('0091') && digits.length === 14) {
    digits = digits.slice(2);
  }

  // Prevent duplicate country codes (e.g., 91919876543210 -> 9876543210)
  while (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }

  // Remove leading trunk 0 (e.g., 09876543210 -> 9876543210)
  while (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Validate 10-digit Indian mobile number (must start with 6, 7, 8, or 9)
  if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      raw: input,
      digits10: digits,
      e164: '',
      waNumber: '',
      display: input,
      error: `Invalid Indian mobile number: "${input}". Expected a valid 10-digit number starting with 6–9.`,
    };
  }

  return {
    valid: true,
    raw: input,
    digits10: digits,
    e164: `+91${digits}`,
    waNumber: `91${digits}`,
    display: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
  };
}

export function validateMobileNumber(raw?: string | null): { valid: boolean; error?: string } {
  const res = normalizeIndianMobileNumber(raw);
  return { valid: res.valid, error: res.error };
}

/**
 * Opens native Android / Desktop phone dialer using the tel: protocol.
 * Never initiates calls automatically without user confirmation in the dialer.
 */
export function openCustomerDialer(rawMobile?: string | null): {
  ok: boolean;
  error?: string;
  normalized?: NormalizedMobileResult;
} {
  const norm = normalizeIndianMobileNumber(rawMobile);
  if (!norm.valid) {
    return { ok: false, error: norm.error || 'Invalid mobile number' };
  }

  const link = document.createElement('a');
  link.href = `tel:${norm.e164}`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { ok: true, normalized: norm };
}

/**
 * Generates a populated WhatsApp message from a template & language, replacing all available variables.
 */
export function generateWhatsAppMessage(
  templateId: MessageTemplateId,
  lang: MessageLanguage,
  variables: WhatsAppVariables,
  templates: WhatsAppTemplate[] = DEFAULT_WHATSAPP_TEMPLATES
): string {
  const tpl = templates.find((t) => t.id === templateId) || templates[0];
  const rawBody = tpl?.body[lang] || tpl?.body.en || '';

  const replacements: Record<string, string> = {
    '{{CustomerName}}': variables.CustomerName?.trim() || 'Valued Customer',
    '{{MobileNumber}}': variables.MobileNumber?.trim() || '',
    '{{VehicleNumber}}': variables.VehicleNumber?.trim() || 'your vehicle',
    '{{PolicyNumber}}': variables.PolicyNumber?.trim() || 'N/A',
    '{{InsuranceCompany}}': variables.InsuranceCompany?.trim() || 'your insurer',
    '{{ExpiryDate}}': variables.ExpiryDate?.trim() || 'upcoming date',
    '{{DueDate}}': variables.DueDate?.trim() || variables.ExpiryDate?.trim() || 'upcoming due date',
    '{{GraceDate}}': variables.GraceDate?.trim() || 'grace period end',
    '{{PremiumAmount}}': variables.PremiumAmount?.trim() || 'as per policy',
    '{{ClaimID}}': variables.ClaimID?.trim() || 'N/A',
    '{{ClaimStatus}}': variables.ClaimStatus?.trim() || 'Under Process',
    '{{VehicleOrHospital}}': variables.VehicleOrHospital?.trim() || '—',
    '{{PendingDocuments}}': variables.PendingDocuments?.trim()
      ? `📎 *Pending Docs:* ${variables.PendingDocuments.trim()}`
      : '📎 *Pending Docs:* None (All Clear ✅)',
    '{{NextFollowUpDate}}': variables.NextFollowUpDate?.trim()
      ? `📅 *Next Follow-up:* ${variables.NextFollowUpDate.trim()}`
      : '',
    '{{ApprovedAmount}}': variables.ApprovedAmount?.trim()
      ? `💰 *Approved / Settled:* *${variables.ApprovedAmount.trim()}*`
      : '',
    '{{ClaimRemarks}}': variables.ClaimRemarks?.trim()
      ? `📝 *Note:* ${variables.ClaimRemarks.trim()}`
      : '',
    '{{TrackingLink}}': variables.TrackingLink?.trim()
      ? `🔗 *Check Live Status Anytime:*\n${variables.TrackingLink.trim()}`
      : '',
    '{{PaymentLink}}': variables.PaymentLink?.trim()
      ? `🔗 *Payment / Renewal Link:* ${variables.PaymentLink.trim()}`
      : '',
    '{{ProductName}}': variables.ProductName?.trim() || 'Insurance / Financial Plan',
    '{{CallbackDate}}': variables.CallbackDate?.trim() || 'today',
    '{{CallbackTime}}': variables.CallbackTime?.trim() || 'scheduled time',
    '{{ShortNote}}': variables.ShortNote?.trim() ? `📝 *Note:* ${variables.ShortNote.trim()}` : '',
  };

  let output = rawBody;
  for (const [token, val] of Object.entries(replacements)) {
    output = output.split(token).join(val);
  }
  return output.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Normalizes a WhatsApp message to NFC UTF-8 and strips any stray replacement characters (\uFFFD).
 */
export function sanitizeWhatsAppText(message?: string): string {
  if (!message) return '';
  return message.normalize('NFC').replace(/\uFFFD/g, '').trim();
}

/**
 * Opens the customer's WhatsApp chat using https://api.whatsapp.com/send (or https://web.whatsapp.com/send).
 * NOTE: Deliberately avoids https://wa.me/... because wa.me's server-side 302 redirect can corrupt
 * multi-byte UTF-8 emojis into replacement characters () on Windows WhatsApp Desktop / Beta.
 * Never sends messages automatically; user reviews and presses Send in WhatsApp.
 */
export function openCustomerWhatsApp(
  rawMobile?: string | null,
  message?: string,
  mode: 'default' | 'web' = 'default'
): {
  ok: boolean;
  url?: string;
  error?: string;
  normalized?: NormalizedMobileResult;
} {
  const norm = normalizeIndianMobileNumber(rawMobile);
  if (!norm.valid) {
    return { ok: false, error: norm.error || 'Invalid mobile number' };
  }

  const cleanMsg = sanitizeWhatsAppText(message);
  const baseEndpoint =
    mode === 'web'
      ? 'https://web.whatsapp.com/send'
      : 'https://api.whatsapp.com/send';

  const url = cleanMsg
    ? `${baseEndpoint}?phone=${norm.waNumber}&text=${encodeURIComponent(cleanMsg)}`
    : `${baseEndpoint}?phone=${norm.waNumber}`;

  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { ok: true, url, normalized: norm };
}
