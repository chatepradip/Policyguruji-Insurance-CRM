import {
  BirthdayRecord,
  ClaimRecord,
  Customer360,
  DuplicateWarning,
  GenericPolicy,
  HealthPolicy,
  KycRecord,
  LEAD_PRODUCT_CATEGORIES,
  LEAD_STAGES,
  LeadProductCategory,
  LeadRecord,
  LeadStage,
  LifePolicy,
  MotorPolicy,
  SheetMappingConfig,
  SheetModuleKey,
} from '../types/crm';
import {
  calculateDaysRemaining,
  classifyExpiryBucket,
  getPolicyStatusFromDays,
  parseCurrencyNumber,
  parseIndianDate,
} from '../utils/formatters';
import { normalizeIndianMobileNumber } from '../utils/communication';

export interface FieldSchemaSpec {
  key: string;
  label: string;
  exactHeader: string;
  aliases: string[];
  required?: boolean;
  isFormulaProtected?: boolean;
  sensitive?: boolean;
}

/**
 * EXACT 20 Motor Insurance Google Sheet headers specified by PolicyGuruji
 */
export const MOTOR_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'expiryDate', label: 'Expiry Date', exactHeader: 'Expiry Date', aliases: ['policy expiry date', 'expiry', 'exp date'], required: true },
  { key: 'sheetDays', label: 'Days (Sheet)', exactHeader: 'Days', aliases: ['days left', 'days remaining'], isFormulaProtected: true },
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['insured name', 'name', 'client name'], required: true },
  { key: 'phone', label: 'Phone (Fallback)', exactHeader: 'Phone', aliases: ['phone number', 'alternate mobile', 'contact'] },
  { key: 'registrationDate', label: 'Registration Date', exactHeader: 'Registration Date', aliases: ['reg date', 'regn date'] },
  { key: 'manufacturingYear', label: 'Manufacturing Year', exactHeader: 'Manufacturing Year', aliases: ['mfg year', 'make year', 'year'] },
  { key: 'registrationNo', label: 'Registration No', exactHeader: 'Registration No', aliases: ['vehicle registration number', 'vehicle no', 'reg no', 'regn no'], required: true },
  { key: 'policyNo', label: 'Policy No.', exactHeader: 'Policy No.', aliases: ['policy no', 'policy number'], required: true },
  { key: 'insurer', label: 'Insurer', exactHeader: 'Insurer', aliases: ['insurance company', 'company'] },
  { key: 'productName', label: 'Product Name', exactHeader: 'Product Name', aliases: ['product', 'policy type', 'plan'] },
  { key: 'vertical', label: 'Vertical', exactHeader: 'Vertical', aliases: ['vehicle type', 'category'] },
  { key: 'renewalPremium', label: 'Renewal Premium', exactHeader: 'Renewal Premium', aliases: ['premium', 'net premium', 'gross premium'] },
  { key: 'viewMoreQuote', label: 'View More Quote', exactHeader: 'View More Quote', aliases: ['quote link', 'quotation link', 'more quote'] },
  { key: 'paymentLink', label: 'Payment Link', exactHeader: 'Payment Link', aliases: ['pay link', 'renewal payment link'] },
  { key: 'renewalNoticeUrl', label: 'Renewal Notice URL', exactHeader: 'Renewal Notice URL', aliases: ['renewal notice', 'policy document link', 'notice url'] },
  { key: 'insurerNotice', label: 'Insurer Notice', exactHeader: 'Insurer Notice', aliases: ['company notice', 'insurer renewal notice'] },
  { key: 'engineNo', label: 'Engine No', exactHeader: 'Engine No', aliases: ['engine number', 'engine'] },
  { key: 'chassisNo', label: 'Chassis No', exactHeader: 'Chassis No', aliases: ['chassis number', 'chassis'] },
  { key: 'source', label: 'Source', exactHeader: 'Source', aliases: ['lead source', 'agent', 'channel'] },
  { key: 'customerMobile', label: 'Customer Mobile', exactHeader: 'Customer Mobile', aliases: ['mobile', 'mobile number', 'mobile no'], required: true },
];

/**
 * EXACT 16 Health Insurance Google Sheet headers specified by PolicyGuruji
 * Note: "Sum Insuard" exact spelling preserved for Sheets, displayed as "Sum Insured" in CRM.
 */
export const HEALTH_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'expiryDate', label: 'Expiry Date', exactHeader: 'Expiry Date', aliases: ['policy expiry date', 'renewal date'], required: true },
  { key: 'proposerFirstName', label: 'Proposer First Name', exactHeader: 'Proposer First Name', aliases: ['first name', 'customer first name'], required: true },
  { key: 'proposerLastName', label: 'Proposer Last Name', exactHeader: 'Proposer Last Name', aliases: ['last name', 'surname'] },
  { key: 'proposerMobile', label: 'Proposer Mobile', exactHeader: 'Proposer Mobile', aliases: ['mobile', 'mobile number'], required: true },
  { key: 'policyNo', label: 'Policy No.', exactHeader: 'Policy No.', aliases: ['policy no', 'policy number'], required: true },
  { key: 'company', label: 'Company', exactHeader: 'Company', aliases: ['insurance company', 'insurer'] },
  { key: 'premium', label: 'Premium', exactHeader: 'Premium', aliases: ['renewal premium', 'gross premium'] },
  { key: 'paymentLink', label: 'Payment Link', exactHeader: 'Payment Link', aliases: ['pay link'] },
  { key: 'renewalNotice', label: 'Renewal Notice', exactHeader: 'Renewal Notice', aliases: ['renewal notice url', 'policy document link'] },
  { key: 'companyRenewalNotice', label: 'Company Renewal Notice', exactHeader: 'Company Renewal Notice', aliases: ['insurer notice'] },
  { key: 'endDate', label: 'End Date', exactHeader: 'End Date', aliases: ['policy end date'] },
  { key: 'sumInsured', label: 'Sum Insured', exactHeader: 'Sum Insuard', aliases: ['sum insured', 'si', 'cover amount'] },
  { key: 'planType', label: 'Plan Type', exactHeader: 'Plan Type', aliases: ['policy type', 'cover type'] },
  { key: 'planName', label: 'Plan Name', exactHeader: 'Plan Name', aliases: ['product name', 'plan'] },
  { key: 'tenure', label: 'Tenure', exactHeader: 'Tenure', aliases: ['policy tenure', 'term'] },
  { key: 'customerPhone', label: 'Customer Phone (Fallback)', exactHeader: 'Customer Phone', aliases: ['phone', 'alternate mobile'] },
];

/**
 * EXACT 25 Life Insurance Google Sheet headers specified by PolicyGuruji
 */
export const LIFE_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'sheetDays', label: 'DAYS (Sheet)', exactHeader: 'DAYS', aliases: ['days', 'days remaining'], isFormulaProtected: true },
  { key: 'src', label: 'SRC', exactHeader: 'SRC', aliases: ['source'] },
  { key: 'policyNo', label: 'Policy No', exactHeader: 'Policy No', aliases: ['policy no.', 'policy number'], required: true },
  { key: 'productName', label: 'Product Name', exactHeader: 'Product Name', aliases: ['plan name', 'product'] },
  { key: 'clientName', label: 'Client Name', exactHeader: 'Client Name', aliases: ['customer name', 'policy holder', 'name'], required: true },
  { key: 'premiumAmountWithTax', label: 'Premium Amount with Tax', exactHeader: 'Premium Amount with Tax', aliases: ['premium', 'modal premium', 'premium amount'] },
  { key: 'suspenseAmount', label: 'Suspense Amount', exactHeader: 'Suspense Amount', aliases: ['suspense'] },
  { key: 'paidNotPaid', label: 'PAID/NOT-PAID', exactHeader: 'PAID/NOT-PAID', aliases: ['payment status', 'paid status', 'status'] },
  { key: 'policyCommencementDate', label: 'Policy Commencement Date', exactHeader: 'Policy Commencement Date', aliases: ['commencement date', 'start date', 'doc'] },
  { key: 'dueDate', label: 'Due Date', exactHeader: 'Due Date', aliases: ['premium due date', 'fup'], required: true },
  { key: 'paidToDate', label: 'Paid To Date', exactHeader: 'Paid To Date', aliases: ['ptd', 'paid upto'] },
  { key: 'graceDate', label: 'Grace Date', exactHeader: 'Grace Date', aliases: ['grace end date', 'grace period end'] },
  { key: 'renewalCollectionMethod', label: 'Renewal Collection Method', exactHeader: 'Renewal Collection Method', aliases: ['collection method', 'payment mode'] },
  { key: 'customerBankAccountNumber', label: 'Customer Bank Account Number', exactHeader: 'Customer Bank Account Number', aliases: ['bank account', 'account number'], sensitive: true },
  { key: 'customerBankName', label: 'Customer Bank Name', exactHeader: 'Customer Bank Name', aliases: ['bank name'] },
  { key: 'paymentMethodFlagging', label: 'Payment Method Flagging', exactHeader: 'Payment Method Flagging', aliases: ['payment flagging', 'nach flag'] },
  { key: 'billingFrequency', label: 'Billing Frequency', exactHeader: 'Billing Frequency', aliases: ['mode', 'premium payment frequency', 'frequency'] },
  { key: 'siFlag', label: 'SI Flag', exactHeader: 'SI Flag', aliases: ['standing instruction', 'ecs flag'] },
  { key: 'clientContact', label: 'Client Contact', exactHeader: 'Client Contact', aliases: ['mobile', 'customer mobile', 'phone'], required: true },
  { key: 'policyHolderEmailId', label: 'Policy Holder Email ID', exactHeader: 'Policy Holder Email ID', aliases: ['email', 'email id'] },
  { key: 'lgCode', label: 'LG Code', exactHeader: 'LG Code', aliases: ['lg'] },
  { key: 'zbancnum', label: 'Zbancnum', exactHeader: 'Zbancnum', aliases: ['bancnum'] },
  { key: 'agentId', label: 'Agent ID', exactHeader: 'Agent ID', aliases: ['advisor id'] },
  { key: 'agentName', label: 'Agent Name', exactHeader: 'Agent Name', aliases: ['advisor name'] },
  { key: 'renewalLink', label: 'Renewal Link', exactHeader: 'Renewal Link', aliases: ['payment link', 'pay link'] },
];

export const TERM_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['client name', 'name', 'proposer name'], required: true },
  { key: 'mobile', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['client contact', 'customer mobile', 'mobile', 'phone'], required: true },
  { key: 'policyNo', label: 'Policy Number', exactHeader: 'Policy Number', aliases: ['policy no', 'policy no.'], required: true },
  { key: 'insurer', label: 'Insurance Company', exactHeader: 'Insurance Company', aliases: ['insurer', 'company'] },
  { key: 'productName', label: 'Product Name', exactHeader: 'Product Name', aliases: ['plan name', 'product'] },
  { key: 'sumAssured', label: 'Sum Assured', exactHeader: 'Sum Assured', aliases: ['cover amount', 'sum insured'] },
  { key: 'premium', label: 'Premium', exactHeader: 'Premium', aliases: ['premium amount', 'annual premium'] },
  { key: 'paymentFrequency', label: 'Premium Payment Frequency', exactHeader: 'Premium Payment Frequency', aliases: ['billing frequency', 'mode'] },
  { key: 'startDate', label: 'Policy Start Date', exactHeader: 'Policy Start Date', aliases: ['commencement date', 'start date'] },
  { key: 'maturityDate', label: 'Maturity Date', exactHeader: 'Maturity Date', aliases: ['end date'] },
  { key: 'dueDate', label: 'Premium Due Date', exactHeader: 'Premium Due Date', aliases: ['due date', 'expiry date'] },
  { key: 'policyStatus', label: 'Policy Status', exactHeader: 'Policy Status', aliases: ['status', 'paid/not-paid'] },
  { key: 'nomineeDetails', label: 'Nominee Details', exactHeader: 'Nominee Details', aliases: ['nominee'] },
  { key: 'documentLink', label: 'Policy Document Link', exactHeader: 'Policy Document Link', aliases: ['renewal link', 'document link'] },
];

export const CLAIMS_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'claimId', label: 'Claim ID', exactHeader: 'Claim ID', aliases: ['claim no', 'claim number'], required: true },
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['client name', 'insured name', 'name'], required: true },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'customer mobile', 'phone', 'contact'], required: true },
  { key: 'policyNumber', label: 'Policy Number', exactHeader: 'Policy Number', aliases: ['policy no', 'policy no.'] },
  { key: 'insuranceCompany', label: 'Insurance Company', exactHeader: 'Insurance Company', aliases: ['insurer', 'company'] },
  { key: 'claimType', label: 'Claim Type', exactHeader: 'Claim Type', aliases: ['type', 'category', 'product'] },
  { key: 'claimRegistrationDate', label: 'Claim Registration Date', exactHeader: 'Claim Registration Date', aliases: ['reg date', 'intimation date'] },
  { key: 'dateOfIncident', label: 'Date of Incident', exactHeader: 'Date of Incident', aliases: ['incident date', 'loss date', 'dol'] },
  { key: 'claimAmount', label: 'Claim Amount', exactHeader: 'Claim Amount', aliases: ['estimated amount', 'amount'] },
  { key: 'claimStatus', label: 'Claim Status', exactHeader: 'Claim Status', aliases: ['status'] },
  { key: 'surveyorDetails', label: 'Surveyor Details', exactHeader: 'Surveyor Details', aliases: ['surveyor', 'tpa details'] },
  { key: 'requiredDocuments', label: 'Required Documents', exactHeader: 'Required Documents', aliases: ['docs required'] },
  { key: 'pendingDocuments', label: 'Pending Documents', exactHeader: 'Pending Documents', aliases: ['docs pending'] },
  { key: 'lastFollowUpDate', label: 'Last Follow-up Date', exactHeader: 'Last Follow-up Date', aliases: ['last follow up'] },
  { key: 'nextFollowUpDate', label: 'Next Follow-up Date', exactHeader: 'Next Follow-up Date', aliases: ['next follow up', 'follow up date'] },
  { key: 'settlementAmount', label: 'Settlement Amount', exactHeader: 'Settlement Amount', aliases: ['settled amount', 'approved amount'] },
  { key: 'settlementDate', label: 'Settlement Date', exactHeader: 'Settlement Date', aliases: ['settled date'] },
  { key: 'claimRemarks', label: 'Claim Remarks', exactHeader: 'Claim Remarks', aliases: ['remarks', 'notes'] },
  { key: 'documentLinks', label: 'Document Links', exactHeader: 'Document Links', aliases: ['documents', 'drive link', 'doc link'] },
];

export const MOTOR_CLAIMS_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'claimId', label: 'Claim ID', exactHeader: 'Claim ID', aliases: ['claim no', 'claim number'], required: true },
  { key: 'claimRegistrationDate', label: 'Claim Registration Date', exactHeader: 'Claim Registration Date', aliases: ['reg date', 'intimation date'] },
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['client name', 'insured name', 'name'], required: true },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'customer mobile', 'phone', 'contact'], required: true },
  { key: 'policyNumber', label: 'Policy Number', exactHeader: 'Policy Number', aliases: ['policy no', 'policy no.'], required: true },
  { key: 'vehicleNumber', label: 'Vehicle Number', exactHeader: 'Vehicle Number', aliases: ['registration no', 'vehicle no', 'reg no'], required: true },
  { key: 'insuranceCompany', label: 'Insurance Company', exactHeader: 'Insurance Company', aliases: ['insurer', 'company'] },
  { key: 'claimType', label: 'Claim Type', exactHeader: 'Claim Type', aliases: ['type', 'category'] },
  { key: 'dateOfIncident', label: 'Date of Accident', exactHeader: 'Date of Accident', aliases: ['date of incident', 'accident date', 'loss date', 'dol'] },
  { key: 'garageOrHospitalName', label: 'Garage / Workshop Name', exactHeader: 'Garage / Workshop Name', aliases: ['garage name', 'workshop', 'garage'] },
  { key: 'surveyorDetails', label: 'Surveyor Name & Contact', exactHeader: 'Surveyor Name & Contact', aliases: ['surveyor details', 'surveyor'] },
  { key: 'claimAmount', label: 'Estimated Claim Amount', exactHeader: 'Estimated Claim Amount', aliases: ['claim amount', 'estimated amount', 'amount'] },
  { key: 'claimStatus', label: 'Claim Status', exactHeader: 'Claim Status', aliases: ['status'], required: true },
  { key: 'pendingDocuments', label: 'Pending Documents', exactHeader: 'Pending Documents', aliases: ['docs pending'] },
  { key: 'nextFollowUpDate', label: 'Next Follow-up Date', exactHeader: 'Next Follow-up Date', aliases: ['next follow up', 'follow up date'] },
  { key: 'lastFollowUpDate', label: 'Last Follow-up Date', exactHeader: 'Last Follow-up Date', aliases: ['last follow up'] },
  { key: 'settlementAmount', label: 'Settlement Amount', exactHeader: 'Settlement Amount', aliases: ['settled amount', 'approved amount'] },
  { key: 'settlementDate', label: 'Settlement Date', exactHeader: 'Settlement Date', aliases: ['settled date'] },
  { key: 'claimRemarks', label: 'Claim Remarks', exactHeader: 'Claim Remarks', aliases: ['remarks', 'notes'] },
  { key: 'documentLinks', label: 'Document Links', exactHeader: 'Document Links', aliases: ['documents', 'drive link', 'doc link'] },
];

export const MOTOR_CLAIMS_DEFAULT_HEADERS: string[] = MOTOR_CLAIMS_FIELD_SCHEMA.map((f) => f.exactHeader);

export const HEALTH_CLAIMS_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'claimId', label: 'Claim ID', exactHeader: 'Claim ID', aliases: ['claim no', 'claim number'], required: true },
  { key: 'claimRegistrationDate', label: 'Claim Registration Date', exactHeader: 'Claim Registration Date', aliases: ['reg date', 'intimation date'] },
  { key: 'customerName', label: 'Proposer / Customer Name', exactHeader: 'Proposer / Customer Name', aliases: ['customer name', 'proposer name', 'name'], required: true },
  { key: 'patientName', label: 'Patient Name', exactHeader: 'Patient Name', aliases: ['patient', 'member name'] },
  { key: 'patientRelation', label: 'Patient Relation', exactHeader: 'Patient Relation', aliases: ['relation'] },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'proposer mobile', 'phone', 'contact'], required: true },
  { key: 'policyNumber', label: 'Policy Number', exactHeader: 'Policy Number', aliases: ['policy no', 'policy no.'], required: true },
  { key: 'insuranceCompany', label: 'Insurance Company', exactHeader: 'Insurance Company', aliases: ['insurer', 'company'] },
  { key: 'tpaName', label: 'TPA Name', exactHeader: 'TPA Name', aliases: ['tpa', 'tpa details'] },
  { key: 'claimType', label: 'Claim Category', exactHeader: 'Claim Category', aliases: ['claim type', 'type', 'category'] },
  { key: 'dateOfIncident', label: 'Admission Date', exactHeader: 'Admission Date', aliases: ['date of admission', 'date of incident', 'doa'] },
  { key: 'dischargeDate', label: 'Discharge Date', exactHeader: 'Discharge Date', aliases: ['date of discharge', 'dod'] },
  { key: 'garageOrHospitalName', label: 'Hospital Name', exactHeader: 'Hospital Name', aliases: ['hospital', 'nursing home'] },
  { key: 'claimAmount', label: 'Estimated Claim Amount', exactHeader: 'Estimated Claim Amount', aliases: ['claim amount', 'estimated amount', 'bill amount'] },
  { key: 'claimStatus', label: 'Claim Status', exactHeader: 'Claim Status', aliases: ['status'], required: true },
  { key: 'pendingDocuments', label: 'Pending Documents', exactHeader: 'Pending Documents', aliases: ['docs pending'] },
  { key: 'nextFollowUpDate', label: 'Next Follow-up Date', exactHeader: 'Next Follow-up Date', aliases: ['next follow up', 'follow up date'] },
  { key: 'lastFollowUpDate', label: 'Last Follow-up Date', exactHeader: 'Last Follow-up Date', aliases: ['last follow up'] },
  { key: 'settlementAmount', label: 'Approved / Settled Amount', exactHeader: 'Approved / Settled Amount', aliases: ['settlement amount', 'settled amount', 'approved amount'] },
  { key: 'settlementDate', label: 'Settlement Date', exactHeader: 'Settlement Date', aliases: ['settled date'] },
  { key: 'claimRemarks', label: 'Claim Remarks', exactHeader: 'Claim Remarks', aliases: ['remarks', 'notes'] },
  { key: 'documentLinks', label: 'Document Links', exactHeader: 'Document Links', aliases: ['documents', 'drive link', 'doc link'] },
];

export const HEALTH_CLAIMS_DEFAULT_HEADERS: string[] = HEALTH_CLAIMS_FIELD_SCHEMA.map((f) => f.exactHeader);

export const KYC_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'customerId', label: 'Customer ID', exactHeader: 'Customer ID', aliases: ['cust id', 'id'] },
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['client name', 'name'], required: true },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'customer mobile', 'phone'], required: true },
  { key: 'panNumber', label: 'PAN Card Number', exactHeader: 'PAN Card', aliases: ['pan', 'pan number', 'pan no'], sensitive: true },
  { key: 'panStatus', label: 'PAN Status', exactHeader: 'PAN Card Status', aliases: ['pan status'] },
  { key: 'panDocLink', label: 'PAN Document Link', exactHeader: 'PAN Document Link', aliases: ['pan link', 'pan url'] },
  { key: 'aadhaarNumber', label: 'Aadhaar Card Number', exactHeader: 'Aadhaar Card', aliases: ['aadhaar', 'aadhar', 'aadhaar number', 'aadhaar no'], sensitive: true },
  { key: 'aadhaarStatus', label: 'Aadhaar Status', exactHeader: 'Aadhaar KYC Status', aliases: ['aadhaar status', 'aadhar status'] },
  { key: 'aadhaarDocLink', label: 'Aadhaar Document Link', exactHeader: 'Aadhaar Document Link', aliases: ['aadhaar link', 'aadhar link'] },
  { key: 'rcBookLink', label: 'RC Book Link', exactHeader: 'RC Book', aliases: ['rc link', 'rc book link'] },
  { key: 'drivingLicenceLink', label: 'Driving Licence Link', exactHeader: 'Driving Licence', aliases: ['dl', 'dl link', 'driving license'] },
  { key: 'otherDocLink', label: 'Other Documents Link', exactHeader: 'Other Required Documents', aliases: ['other docs', 'other document link', 'document link'] },
  { key: 'kycStatus', label: 'KYC Status', exactHeader: 'KYC Status', aliases: ['status', 'verification status'] },
  { key: 'remarks', label: 'Remarks', exactHeader: 'Remarks', aliases: ['notes'] },
  { key: 'lastUpdated', label: 'Last Updated', exactHeader: 'Last Updated', aliases: ['updated at', 'modified date'] },
];

export const BIRTHDAYS_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['name', 'client name', 'proposer name', 'full name', 'party name'], required: true },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'customer mobile', 'phone', 'phone number', 'contact', 'client contact', 'whatsapp', 'whatsapp no', 'mobile no'], required: true },
  { key: 'dob', label: 'Date of Birth / Birthday', exactHeader: 'Date of Birth', aliases: ['dob', 'birth date', 'birthday', 'bday', 'date of birth (dob)', 'birth day', 'birthdate'], required: true },
  { key: 'alternateMobile', label: 'Alternate Mobile', exactHeader: 'Alternate Mobile', aliases: ['alt mobile', 'phone 2', 'alternate phone'] },
  { key: 'email', label: 'Email', exactHeader: 'Email', aliases: ['email id', 'mail'] },
  { key: 'city', label: 'City / Location', exactHeader: 'City', aliases: ['address', 'location', 'area'] },
  { key: 'remarks', label: 'Notes / Policy Info', exactHeader: 'Remarks', aliases: ['notes', 'policy type', 'category', 'relation'] },
  { key: 'lastWished', label: 'Last Wished', exactHeader: 'Last Wished', aliases: ['wished', 'wished status', 'status', 'wished year'] },
];

export const LEADS_FIELD_SCHEMA: FieldSchemaSpec[] = [
  { key: 'leadId', label: 'Lead ID', exactHeader: 'Lead ID', aliases: ['id', 'lead no', 'lead number'] },
  { key: 'createdDate', label: 'Created Date', exactHeader: 'Created Date', aliases: ['date', 'entry date', 'lead date'] },
  { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['name', 'client name', 'prospect name', 'lead name'], required: true },
  { key: 'mobileNumber', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'phone', 'contact', 'whatsapp', 'customer mobile'], required: true },
  { key: 'alternateMobile', label: 'Alternate Mobile', exactHeader: 'Alternate Mobile', aliases: ['alt mobile', 'phone 2', 'alternate phone'] },
  { key: 'productCategory', label: 'Product Category', exactHeader: 'Product Category', aliases: ['product', 'insurance type', 'category', 'vertical', 'lead type'], required: true },
  { key: 'stage', label: 'Lead Stage', exactHeader: 'Lead Stage', aliases: ['stage', 'status', 'pipeline stage', 'lead status'], required: true },
  { key: 'leadSource', label: 'Lead Source', exactHeader: 'Lead Source', aliases: ['source', 'channel', 'referred by'] },
  { key: 'expectedPremium', label: 'Expected Premium / Investment', exactHeader: 'Expected Premium', aliases: ['premium', 'expected amount', 'amount', 'ticket size', 'sip amount'] },
  { key: 'callbackDate', label: 'Callback Date', exactHeader: 'Callback Date', aliases: ['call date', 'follow up date', 'next call date', 'followup date', 'reminder date'] },
  { key: 'callbackTime', label: 'Callback Time', exactHeader: 'Callback Time', aliases: ['call time', 'follow up time', 'next call time', 'reminder time', 'time'] },
  { key: 'shortNotes', label: 'Short Communication Notes', exactHeader: 'Short Communication Notes', aliases: ['notes', 'short note', 'remarks', 'communication notes', 'call notes', 'comments'] },
  { key: 'reminderStatus', label: 'Reminder Status', exactHeader: 'Reminder Status', aliases: ['alert status', 'reminder'] },
  { key: 'assignedTo', label: 'Assigned To', exactHeader: 'Assigned To', aliases: ['owner', 'agent', 'staff', 'executive'] },
  { key: 'lastUpdated', label: 'Last Updated', exactHeader: 'Last Updated', aliases: ['updated at', 'updated date'] },
];

export const LEADS_DEFAULT_HEADERS: string[] = LEADS_FIELD_SCHEMA.map((f) => f.exactHeader);

export const OTHER_FIELD_SCHEMA: FieldSchemaSpec[] = TERM_FIELD_SCHEMA;

export const MODULE_SCHEMAS: Record<SheetModuleKey, FieldSchemaSpec[]> = {
  motor: MOTOR_FIELD_SCHEMA,
  health: HEALTH_FIELD_SCHEMA,
  life: LIFE_FIELD_SCHEMA,
  term: TERM_FIELD_SCHEMA,
  claims: CLAIMS_FIELD_SCHEMA,
  motorClaims: MOTOR_CLAIMS_FIELD_SCHEMA,
  healthClaims: HEALTH_CLAIMS_FIELD_SCHEMA,
  kyc: KYC_FIELD_SCHEMA,
  birthdays: BIRTHDAYS_FIELD_SCHEMA,
  leads: LEADS_FIELD_SCHEMA,
  other: OTHER_FIELD_SCHEMA,
  customers: [
    { key: 'customerId', label: 'Customer ID', exactHeader: 'Customer ID', aliases: ['cust id', 'id'] },
    { key: 'customerName', label: 'Customer Name', exactHeader: 'Customer Name', aliases: ['name', 'client name'], required: true },
    { key: 'mobile', label: 'Mobile Number', exactHeader: 'Mobile Number', aliases: ['mobile', 'customer mobile', 'phone'], required: true },
    { key: 'alternateMobile', label: 'Alternate Mobile', exactHeader: 'Alternate Mobile', aliases: ['alt mobile', 'phone 2'] },
    { key: 'email', label: 'Email', exactHeader: 'Email', aliases: ['email id', 'policy holder email id'] },
    { key: 'dob', label: 'Date of Birth', exactHeader: 'Date of Birth', aliases: ['dob'] },
    { key: 'gender', label: 'Gender', exactHeader: 'Gender', aliases: ['sex'] },
    { key: 'address', label: 'Address', exactHeader: 'Address', aliases: ['full address'] },
    { key: 'city', label: 'City', exactHeader: 'City', aliases: ['town'] },
    { key: 'district', label: 'District', exactHeader: 'District', aliases: ['dist'] },
    { key: 'state', label: 'State', exactHeader: 'State', aliases: [] },
    { key: 'pinCode', label: 'PIN Code', exactHeader: 'PIN Code', aliases: ['pincode', 'zip'] },
    { key: 'registrationDate', label: 'Registration Date', exactHeader: 'Customer Registration Date', aliases: ['reg date', 'joined date'] },
  ],
};

export const MODULE_META: Record<
  SheetModuleKey,
  { title: string; subtitle: string; defaultUniqueHeader: string }
> = {
  motor: {
    title: 'Motor Insurance',
    subtitle: '20 exact headers · Expiry Date alerts · Customer Mobile → Phone fallback',
    defaultUniqueHeader: 'Policy No.',
  },
  health: {
    title: 'Health Insurance',
    subtitle: '16 exact headers (Sum Insuard preserved) · Proposer Mobile → Customer Phone fallback',
    defaultUniqueHeader: 'Policy No.',
  },
  life: {
    title: 'Life Insurance',
    subtitle: '25 exact headers · Due Date & Grace Date alerts · Client Contact · Bank masking',
    defaultUniqueHeader: 'Policy No',
  },
  term: {
    title: 'Term Insurance',
    subtitle: 'Dynamic column mapping · Premium due & maturity reminders',
    defaultUniqueHeader: 'Policy Number',
  },
  claims: {
    title: 'General Claims (Legacy)',
    subtitle: '10-stage claim workflow · Overdue follow-up & settlement tracking',
    defaultUniqueHeader: 'Claim ID',
  },
  motorClaims: {
    title: 'Motor Claims Sheet',
    subtitle: '20 Motor headers · Vehicle No., Garage, Surveyor, Accident Date & Pending Docs',
    defaultUniqueHeader: 'Claim ID',
  },
  healthClaims: {
    title: 'Health Claims Sheet',
    subtitle: '22 Health headers · Patient, Hospital, TPA, Admission/Discharge & Pre-Auth tracking',
    defaultUniqueHeader: 'Claim ID',
  },
  kyc: {
    title: 'Customer KYC Management',
    subtitle: 'Masked PAN/Aadhaar · Restricted Google Drive KYC document uploads',
    defaultUniqueHeader: 'Mobile Number',
  },
  birthdays: {
    title: 'Birthday Wishes Sheet',
    subtitle: 'Daily birthday alerts · One-tap Marathi / Hindi / English WhatsApp wishes & Call',
    defaultUniqueHeader: 'Mobile Number',
  },
  leads: {
    title: 'Lead Management CRM',
    subtitle: 'Auto-created Google Sheet · Stage pipeline · Motor/Health/Life/MF · 5-min Callback Alerts',
    defaultUniqueHeader: 'Lead ID',
  },
  other: {
    title: 'Other Financial Products',
    subtitle: 'Travel, Fire, SME, Marine & other insurance records',
    defaultUniqueHeader: 'Policy Number',
  },
  customers: {
    title: 'Master Customer Sheet (Optional)',
    subtitle: 'Enriches auto-aggregated 360° profiles with DOB, Address & City',
    defaultUniqueHeader: 'Mobile Number',
  },
};

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Auto-maps detected Google Sheet headers to PolicyGuruji CRM fields.
 * Prioritizes exact case-sensitive match, then exact case-insensitive match, then alias match.
 */
export function autoDetectColumnMap(
  module: SheetModuleKey,
  detectedHeaders: string[]
): Record<string, string> {
  const specs = MODULE_SCHEMAS[module];
  const map: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  // Pass 1: Exact case-sensitive match
  for (const spec of specs) {
    const exact = detectedHeaders.find((h) => h === spec.exactHeader);
    if (exact) {
      map[spec.key] = exact;
      usedHeaders.add(exact);
    }
  }

  // Pass 2: Case-insensitive trimmed match
  for (const spec of specs) {
    if (map[spec.key]) continue;
    const ci = detectedHeaders.find(
      (h) => !usedHeaders.has(h) && h.trim().toLowerCase() === spec.exactHeader.trim().toLowerCase()
    );
    if (ci) {
      map[spec.key] = ci;
      usedHeaders.add(ci);
    }
  }

  // Pass 3: Normalized & alias match
  for (const spec of specs) {
    if (map[spec.key]) continue;
    const targets = [spec.exactHeader, ...spec.aliases].map(normHeader);
    const matched = detectedHeaders.find(
      (h) => !usedHeaders.has(h) && targets.includes(normHeader(h))
    );
    if (matched) {
      map[spec.key] = matched;
      usedHeaders.add(matched);
    }
  }

  return map;
}

function getVal(
  rawRow: Record<string, string>,
  columnMap: Record<string, string>,
  key: string,
  fallbackExact?: string
): string {
  const mappedHeader = columnMap[key] || fallbackExact;
  if (mappedHeader && rawRow[mappedHeader] !== undefined) {
    const direct = String(rawRow[mappedHeader] ?? '').trim();
    if (direct !== '') return direct;
  }
  if (fallbackExact && fallbackExact !== mappedHeader && rawRow[fallbackExact] !== undefined) {
    const fb = String(rawRow[fallbackExact] ?? '').trim();
    if (fb !== '') return fb;
  }

  const targets = [mappedHeader, fallbackExact]
    .filter((t): t is string => Boolean(t))
    .map((t) => t.trim().toLowerCase());
  if (targets.length === 0) return '';

  for (const [colKey, val] of Object.entries(rawRow)) {
    if (targets.includes(colKey.trim().toLowerCase())) {
      const trimmed = String(val ?? '').trim();
      if (trimmed !== '') return trimmed;
    }
  }
  return '';
}

export function mapRowsToMotorPolicies(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): { records: MotorPolicy[]; duplicates: DuplicateWarning[] } {
  const cm = config.columnMap;
  const seenPolicyRows = new Map<string, number[]>();

  const records: MotorPolicy[] = rows.map(({ rowNumber, values }) => {
    const expiryDate = getVal(values, cm, 'expiryDate', 'Expiry Date');
    const sheetDays = getVal(values, cm, 'sheetDays', 'Days');
    const customerName = getVal(values, cm, 'customerName', 'Customer Name');
    const phone = getVal(values, cm, 'phone', 'Phone');
    const registrationDate = getVal(values, cm, 'registrationDate', 'Registration Date');
    const manufacturingYear = getVal(values, cm, 'manufacturingYear', 'Manufacturing Year');
    const registrationNo = getVal(values, cm, 'registrationNo', 'Registration No');
    const policyNo = getVal(values, cm, 'policyNo', 'Policy No.');
    const insurer = getVal(values, cm, 'insurer', 'Insurer');
    const productName = getVal(values, cm, 'productName', 'Product Name');
    const vertical = getVal(values, cm, 'vertical', 'Vertical');
    const renewalPremium = getVal(values, cm, 'renewalPremium', 'Renewal Premium');
    const viewMoreQuote = getVal(values, cm, 'viewMoreQuote', 'View More Quote');
    const paymentLink = getVal(values, cm, 'paymentLink', 'Payment Link');
    const renewalNoticeUrl = getVal(values, cm, 'renewalNoticeUrl', 'Renewal Notice URL');
    const insurerNotice = getVal(values, cm, 'insurerNotice', 'Insurer Notice');
    const engineNo = getVal(values, cm, 'engineNo', 'Engine No');
    const chassisNo = getVal(values, cm, 'chassisNo', 'Chassis No');
    const source = getVal(values, cm, 'source', 'Source');
    const customerMobile = getVal(values, cm, 'customerMobile', 'Customer Mobile');

    // Communication Rule: Customer Mobile -> fallback Phone
    const primaryMobile = customerMobile || phone;
    const alternateMobile = customerMobile && phone && customerMobile !== phone ? phone : '';

    // Independently calculate Days Remaining from Expiry Date (never overwrite sheet's Days formula)
    const daysRemaining = calculateDaysRemaining(expiryDate);
    const expiryBucket = classifyExpiryBucket(daysRemaining);
    const policyStatus = getPolicyStatusFromDays(daysRemaining);

    if (policyNo) {
      const k = policyNo.toUpperCase();
      seenPolicyRows.set(k, [...(seenPolicyRows.get(k) ?? []), rowNumber]);
    }

    return {
      id: `motor_${rowNumber}_${policyNo || registrationNo}`,
      sheetRowNumber: rowNumber,
      rawRow: values,
      expiryDate,
      sheetDays,
      customerName,
      phone,
      registrationDate,
      manufacturingYear,
      registrationNo,
      policyNo,
      insurer,
      productName,
      vertical,
      renewalPremium,
      renewalPremiumNumeric: parseCurrencyNumber(renewalPremium),
      viewMoreQuote,
      paymentLink,
      renewalNoticeUrl,
      insurerNotice,
      engineNo,
      chassisNo,
      source,
      customerMobile,
      primaryMobile,
      alternateMobile,
      daysRemaining,
      expiryBucket,
      policyStatus,
    };
  });

  const duplicates: DuplicateWarning[] = [];
  seenPolicyRows.forEach((rowNums, identifier) => {
    if (rowNums.length > 1) {
      duplicates.push({ module: 'motor', identifier, rowNumbers: rowNums });
    }
  });

  return { records, duplicates };
}

export function mapRowsToHealthPolicies(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): { records: HealthPolicy[]; duplicates: DuplicateWarning[] } {
  const cm = config.columnMap;
  const seenPolicyRows = new Map<string, number[]>();

  const records: HealthPolicy[] = rows.map(({ rowNumber, values }) => {
    const expiryDate = getVal(values, cm, 'expiryDate', 'Expiry Date');
    const proposerFirstName = getVal(values, cm, 'proposerFirstName', 'Proposer First Name');
    const proposerLastName = getVal(values, cm, 'proposerLastName', 'Proposer Last Name');
    const customerName = [proposerFirstName, proposerLastName].filter(Boolean).join(' ').trim();
    const proposerMobile = getVal(values, cm, 'proposerMobile', 'Proposer Mobile');
    const policyNo = getVal(values, cm, 'policyNo', 'Policy No.');
    const company = getVal(values, cm, 'company', 'Company');
    const premium = getVal(values, cm, 'premium', 'Premium');
    const paymentLink = getVal(values, cm, 'paymentLink', 'Payment Link');
    const renewalNotice = getVal(values, cm, 'renewalNotice', 'Renewal Notice');
    const companyRenewalNotice = getVal(values, cm, 'companyRenewalNotice', 'Company Renewal Notice');
    const endDate = getVal(values, cm, 'endDate', 'End Date');
    const sumInsured = getVal(values, cm, 'sumInsured', 'Sum Insuard');
    const planType = getVal(values, cm, 'planType', 'Plan Type');
    const planName = getVal(values, cm, 'planName', 'Plan Name');
    const tenure = getVal(values, cm, 'tenure', 'Tenure');
    const customerPhone = getVal(values, cm, 'customerPhone', 'Customer Phone');

    // Communication Rule: Proposer Mobile -> fallback Customer Phone
    const primaryMobile = proposerMobile || customerPhone;
    const alternateMobile = proposerMobile && customerPhone && proposerMobile !== customerPhone ? customerPhone : '';

    const effectiveExpiry = expiryDate || endDate;
    const daysRemaining = calculateDaysRemaining(effectiveExpiry);
    const expiryBucket = classifyExpiryBucket(daysRemaining);
    const renewalStatus = getPolicyStatusFromDays(daysRemaining);

    if (policyNo) {
      const k = policyNo.toUpperCase();
      seenPolicyRows.set(k, [...(seenPolicyRows.get(k) ?? []), rowNumber]);
    }

    return {
      id: `health_${rowNumber}_${policyNo}`,
      sheetRowNumber: rowNumber,
      rawRow: values,
      expiryDate,
      proposerFirstName,
      proposerLastName,
      customerName: customerName || 'Unnamed Proposer',
      proposerMobile,
      policyNo,
      company,
      premium,
      premiumNumeric: parseCurrencyNumber(premium),
      paymentLink,
      renewalNotice,
      companyRenewalNotice,
      endDate,
      sumInsured,
      sumInsuredNumeric: parseCurrencyNumber(sumInsured),
      planType,
      planName,
      tenure,
      customerPhone,
      primaryMobile,
      alternateMobile,
      daysRemaining,
      expiryBucket,
      renewalStatus,
    };
  });

  const duplicates: DuplicateWarning[] = [];
  seenPolicyRows.forEach((rowNums, identifier) => {
    if (rowNums.length > 1) {
      duplicates.push({ module: 'health', identifier, rowNumbers: rowNums });
    }
  });

  return { records, duplicates };
}

export function mapRowsToLifePolicies(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): { records: LifePolicy[]; duplicates: DuplicateWarning[] } {
  const cm = config.columnMap;
  const seenPolicyRows = new Map<string, number[]>();

  const records: LifePolicy[] = rows.map(({ rowNumber, values }) => {
    const sheetDays = getVal(values, cm, 'sheetDays', 'DAYS');
    const src = getVal(values, cm, 'src', 'SRC');
    const policyNo = getVal(values, cm, 'policyNo', 'Policy No');
    const productName = getVal(values, cm, 'productName', 'Product Name');
    const clientName = getVal(values, cm, 'clientName', 'Client Name');
    const premiumAmountWithTax = getVal(values, cm, 'premiumAmountWithTax', 'Premium Amount with Tax');
    const suspenseAmount = getVal(values, cm, 'suspenseAmount', 'Suspense Amount');
    const paidNotPaid = getVal(values, cm, 'paidNotPaid', 'PAID/NOT-PAID');
    const policyCommencementDate = getVal(values, cm, 'policyCommencementDate', 'Policy Commencement Date');
    const dueDate = getVal(values, cm, 'dueDate', 'Due Date');
    const paidToDate = getVal(values, cm, 'paidToDate', 'Paid To Date');
    const graceDate = getVal(values, cm, 'graceDate', 'Grace Date');
    const renewalCollectionMethod = getVal(values, cm, 'renewalCollectionMethod', 'Renewal Collection Method');
    const customerBankAccountNumber = getVal(values, cm, 'customerBankAccountNumber', 'Customer Bank Account Number');
    const customerBankName = getVal(values, cm, 'customerBankName', 'Customer Bank Name');
    const paymentMethodFlagging = getVal(values, cm, 'paymentMethodFlagging', 'Payment Method Flagging');
    const billingFrequency = getVal(values, cm, 'billingFrequency', 'Billing Frequency');
    const siFlag = getVal(values, cm, 'siFlag', 'SI Flag');
    const clientContact = getVal(values, cm, 'clientContact', 'Client Contact');
    const policyHolderEmailId = getVal(values, cm, 'policyHolderEmailId', 'Policy Holder Email ID');
    const lgCode = getVal(values, cm, 'lgCode', 'LG Code');
    const zbancnum = getVal(values, cm, 'zbancnum', 'Zbancnum');
    const agentId = getVal(values, cm, 'agentId', 'Agent ID');
    const agentName = getVal(values, cm, 'agentName', 'Agent Name');
    const renewalLink = getVal(values, cm, 'renewalLink', 'Renewal Link');

    // Life Insurance uses Due Date & Grace Date (separate from Policy Expiry!)
    const daysToDueDate = calculateDaysRemaining(dueDate);
    const daysToGraceDate = calculateDaysRemaining(graceDate);
    const dueBucket = classifyExpiryBucket(daysToDueDate);

    const paidLower = paidNotPaid.toLowerCase();
    const isPaid = paidLower === 'paid' || (paidLower.includes('paid') && !paidLower.includes('not') && !paidLower.includes('unpaid'));
    const inGracePeriod =
      !isPaid &&
      daysToDueDate !== null &&
      daysToDueDate < 0 &&
      daysToGraceDate !== null &&
      daysToGraceDate >= 0;

    let paymentStatusLabel: LifePolicy['paymentStatusLabel'] = 'Unknown';
    if (isPaid) paymentStatusLabel = 'Paid';
    else if (inGracePeriod) paymentStatusLabel = 'Grace Period';
    else if (daysToGraceDate !== null && daysToGraceDate < 0) paymentStatusLabel = 'Overdue';
    else if (daysToDueDate !== null && daysToDueDate < 0) paymentStatusLabel = 'Overdue';
    else if (paidNotPaid) paymentStatusLabel = 'Not Paid';

    if (policyNo) {
      const k = policyNo.toUpperCase();
      seenPolicyRows.set(k, [...(seenPolicyRows.get(k) ?? []), rowNumber]);
    }

    return {
      id: `life_${rowNumber}_${policyNo}`,
      sheetRowNumber: rowNumber,
      rawRow: values,
      sheetDays,
      src,
      policyNo,
      productName,
      clientName: clientName || 'Unnamed Client',
      premiumAmountWithTax,
      premiumNumeric: parseCurrencyNumber(premiumAmountWithTax),
      suspenseAmount,
      paidNotPaid,
      policyCommencementDate,
      dueDate,
      paidToDate,
      graceDate,
      renewalCollectionMethod,
      customerBankAccountNumber,
      customerBankName,
      paymentMethodFlagging,
      billingFrequency,
      siFlag,
      clientContact,
      policyHolderEmailId,
      lgCode,
      zbancnum,
      agentId,
      agentName,
      renewalLink,
      primaryMobile: clientContact,
      daysToDueDate,
      daysToGraceDate,
      dueBucket,
      inGracePeriod,
      paymentStatusLabel,
    };
  });

  const duplicates: DuplicateWarning[] = [];
  seenPolicyRows.forEach((rowNums, identifier) => {
    if (rowNums.length > 1) {
      duplicates.push({ module: 'life', identifier, rowNumbers: rowNums });
    }
  });

  return { records, duplicates };
}

export function mapRowsToGenericPolicies(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig,
  module: 'term' | 'other'
): { records: GenericPolicy[]; duplicates: DuplicateWarning[] } {
  const cm = config.columnMap;
  const seenPolicyRows = new Map<string, number[]>();

  const records: GenericPolicy[] = rows.map(({ rowNumber, values }) => {
    const customerName = getVal(values, cm, 'customerName', 'Customer Name');
    const mobile = getVal(values, cm, 'mobile', 'Mobile Number');
    const policyNo = getVal(values, cm, 'policyNo', 'Policy Number');
    const insurer = getVal(values, cm, 'insurer', 'Insurance Company');
    const productName = getVal(values, cm, 'productName', 'Product Name');
    const sumAssured = getVal(values, cm, 'sumAssured', 'Sum Assured');
    const premium = getVal(values, cm, 'premium', 'Premium');
    const paymentFrequency = getVal(values, cm, 'paymentFrequency', 'Premium Payment Frequency');
    const startDate = getVal(values, cm, 'startDate', 'Policy Start Date');
    const maturityDate = getVal(values, cm, 'maturityDate', 'Maturity Date');
    const dueDate = getVal(values, cm, 'dueDate', 'Premium Due Date');
    const policyStatus = getVal(values, cm, 'policyStatus', 'Policy Status');
    const nomineeDetails = getVal(values, cm, 'nomineeDetails', 'Nominee Details');
    const documentLink = getVal(values, cm, 'documentLink', 'Policy Document Link');

    const daysRemaining = calculateDaysRemaining(dueDate || maturityDate);
    const expiryBucket = classifyExpiryBucket(daysRemaining);

    if (policyNo) {
      const k = policyNo.toUpperCase();
      seenPolicyRows.set(k, [...(seenPolicyRows.get(k) ?? []), rowNumber]);
    }

    return {
      id: `${module}_${rowNumber}_${policyNo}`,
      module,
      sheetRowNumber: rowNumber,
      rawRow: values,
      customerName: customerName || 'Unnamed Customer',
      mobile,
      policyNo,
      insurer,
      productName,
      sumAssured,
      premium,
      premiumNumeric: parseCurrencyNumber(premium),
      paymentFrequency,
      startDate,
      maturityDate,
      dueDate,
      policyStatus: policyStatus || getPolicyStatusFromDays(daysRemaining),
      nomineeDetails,
      documentLink,
      daysRemaining,
      expiryBucket,
    };
  });

  const duplicates: DuplicateWarning[] = [];
  seenPolicyRows.forEach((rowNums, identifier) => {
    if (rowNums.length > 1) {
      duplicates.push({ module, identifier, rowNumbers: rowNums });
    }
  });

  return { records, duplicates };
}

export function mapRowsToClaims(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig,
  sourceModule: 'motorClaims' | 'healthClaims' | 'claims' = 'claims'
): ClaimRecord[] {
  const cm = config.columnMap;
  return rows.map(({ rowNumber, values }) => {
    const claimId = getVal(values, cm, 'claimId', 'Claim ID') || `CLM-${rowNumber}`;
    const nextFollowUpDate = getVal(values, cm, 'nextFollowUpDate', 'Next Follow-up Date');
    const claimStatus = getVal(values, cm, 'claimStatus', 'Claim Status') || 'New Claim';
    const claimType = getVal(
      values,
      cm,
      'claimType',
      sourceModule === 'healthClaims' ? 'Claim Category' : 'Claim Type'
    );
    const closedStatuses = ['settled', 'closed', 'rejected'];
    const daysToFollowUp = calculateDaysRemaining(nextFollowUpDate);
    const isOverdueFollowUp =
      !closedStatuses.includes(claimStatus.toLowerCase()) &&
      daysToFollowUp !== null &&
      daysToFollowUp < 0;

    const claimCategory: 'motor' | 'health' | 'general' =
      sourceModule === 'motorClaims'
        ? 'motor'
        : sourceModule === 'healthClaims'
        ? 'health'
        : /motor|car|bike|vehicle|own damage|tp/i.test(claimType)
        ? 'motor'
        : /health|medi|cashless|hospital/i.test(claimType)
        ? 'health'
        : 'general';

    const claimAmount = getVal(
      values,
      cm,
      'claimAmount',
      sourceModule === 'claims' ? 'Claim Amount' : 'Estimated Claim Amount'
    );
    const settlementAmount = getVal(
      values,
      cm,
      'settlementAmount',
      sourceModule === 'healthClaims' ? 'Approved / Settled Amount' : 'Settlement Amount'
    );

    return {
      id: `${sourceModule}_${rowNumber}_${claimId}`,
      sourceModule,
      claimCategory,
      sheetRowNumber: rowNumber,
      rawRow: values,
      claimId,
      customerName: getVal(
        values,
        cm,
        'customerName',
        sourceModule === 'healthClaims' ? 'Proposer / Customer Name' : 'Customer Name'
      ),
      mobileNumber: getVal(values, cm, 'mobileNumber', 'Mobile Number'),
      policyNumber: getVal(values, cm, 'policyNumber', 'Policy Number'),
      insuranceCompany: getVal(values, cm, 'insuranceCompany', 'Insurance Company'),
      claimType,
      claimRegistrationDate: getVal(values, cm, 'claimRegistrationDate', 'Claim Registration Date'),
      dateOfIncident: getVal(
        values,
        cm,
        'dateOfIncident',
        sourceModule === 'motorClaims'
          ? 'Date of Accident'
          : sourceModule === 'healthClaims'
          ? 'Admission Date'
          : 'Date of Incident'
      ),
      claimAmount,
      claimAmountNumeric: parseCurrencyNumber(claimAmount),
      claimStatus,
      surveyorDetails: getVal(
        values,
        cm,
        'surveyorDetails',
        sourceModule === 'motorClaims' ? 'Surveyor Name & Contact' : 'Surveyor Details'
      ),
      vehicleNumber: getVal(values, cm, 'vehicleNumber', 'Vehicle Number'),
      garageOrHospitalName: getVal(
        values,
        cm,
        'garageOrHospitalName',
        sourceModule === 'healthClaims' ? 'Hospital Name' : 'Garage / Workshop Name'
      ),
      patientName: getVal(values, cm, 'patientName', 'Patient Name'),
      patientRelation: getVal(values, cm, 'patientRelation', 'Patient Relation'),
      tpaName: getVal(values, cm, 'tpaName', 'TPA Name'),
      dischargeDate: getVal(values, cm, 'dischargeDate', 'Discharge Date'),
      requiredDocuments: getVal(values, cm, 'requiredDocuments', 'Required Documents'),
      pendingDocuments: getVal(values, cm, 'pendingDocuments', 'Pending Documents'),
      lastFollowUpDate: getVal(values, cm, 'lastFollowUpDate', 'Last Follow-up Date'),
      nextFollowUpDate,
      settlementAmount,
      settlementAmountNumeric: parseCurrencyNumber(settlementAmount),
      settlementDate: getVal(values, cm, 'settlementDate', 'Settlement Date'),
      claimRemarks: getVal(values, cm, 'claimRemarks', 'Claim Remarks'),
      documentLinks: getVal(values, cm, 'documentLinks', 'Document Links'),
      isOverdueFollowUp,
    };
  });
}

export function mapRowsToKyc(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): KycRecord[] {
  const cm = config.columnMap;
  return rows.map(({ rowNumber, values }) => ({
    id: `kyc_${rowNumber}`,
    sheetRowNumber: rowNumber,
    rawRow: values,
    customerId: getVal(values, cm, 'customerId', 'Customer ID'),
    customerName: getVal(values, cm, 'customerName', 'Customer Name'),
    mobileNumber: getVal(values, cm, 'mobileNumber', 'Mobile Number'),
    panNumber: getVal(values, cm, 'panNumber', 'PAN Card'),
    panStatus: getVal(values, cm, 'panStatus', 'PAN Card Status'),
    panDocLink: getVal(values, cm, 'panDocLink', 'PAN Document Link'),
    aadhaarNumber: getVal(values, cm, 'aadhaarNumber', 'Aadhaar Card'),
    aadhaarStatus: getVal(values, cm, 'aadhaarStatus', 'Aadhaar KYC Status'),
    aadhaarDocLink: getVal(values, cm, 'aadhaarDocLink', 'Aadhaar Document Link'),
    rcBookLink: getVal(values, cm, 'rcBookLink', 'RC Book'),
    drivingLicenceLink: getVal(values, cm, 'drivingLicenceLink', 'Driving Licence'),
    otherDocLink: getVal(values, cm, 'otherDocLink', 'Other Required Documents'),
    kycStatus: getVal(values, cm, 'kycStatus', 'KYC Status') || 'Pending',
    remarks: getVal(values, cm, 'remarks', 'Remarks'),
    lastUpdated: getVal(values, cm, 'lastUpdated', 'Last Updated'),
  }));
}

const SHORT_MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};

/**
 * Computes birthday month, day, days remaining until next birthday, and turning age.
 * Supports full dates (DD/MM/YYYY, DD-MMM-YYYY, YYYY-MM-DD, serials) AND day-month only (e.g. "07 Dec" or "07/12").
 */
export function computeBirthdayMetrics(rawDob?: string | null): {
  birthMonth: number | null;
  birthDay: number | null;
  isToday: boolean;
  daysUntilBirthday: number | null;
  ageTurning: number | null;
  bucket: BirthdayRecord['bucket'];
} {
  const str = String(rawDob ?? '').trim();
  if (!str) {
    return { birthMonth: null, birthDay: null, isToday: false, daysUntilBirthday: null, ageTurning: null, bucket: 'unknown' };
  }

  let month: number | null = null;
  let day: number | null = null;
  let birthYear: number | null = null;

  // Check yearless day-month patterns FIRST so JS Date() doesn't misinterpret "07/12" as MM/DD or invent year 2001
  const dmText = str.match(/^(\d{1,2})[\s\-/.]+([A-Za-z]{3,9})$/);
  const mdText = str.match(/^([A-Za-z]{3,9})[\s\-/.]+(\d{1,2})$/);
  const dmNum = str.match(/^(\d{1,2})[-/.](\d{1,2})$/);

  if (dmText && SHORT_MONTHS[dmText[2].toLowerCase()] !== undefined) {
    day = Number(dmText[1]);
    month = SHORT_MONTHS[dmText[2].toLowerCase()];
  } else if (mdText && SHORT_MONTHS[mdText[1].toLowerCase()] !== undefined) {
    month = SHORT_MONTHS[mdText[1].toLowerCase()];
    day = Number(mdText[2]);
  } else if (dmNum) {
    const first = Number(dmNum[1]);
    const second = Number(dmNum[2]);
    // Indian convention DD/MM unless second > 12 (then MM/DD)
    if (second >= 1 && second <= 12) {
      day = first;
      month = second - 1;
    } else if (first >= 1 && first <= 12) {
      month = first - 1;
      day = second;
    }
  } else {
    const parsedFull = parseIndianDate(str);
    if (parsedFull) {
      month = parsedFull.getMonth();
      day = parsedFull.getDate();
      const y = parsedFull.getFullYear();
      if (y >= 1900 && y <= new Date().getFullYear()) {
        birthYear = y;
      }
    }
  }

  if (month === null || day === null || month < 0 || month > 11 || day < 1 || day > 31) {
    return { birthMonth: null, birthDay: null, isToday: false, daysUntilBirthday: null, ageTurning: null, bucket: 'unknown' };
  }

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nextBday = new Date(now.getFullYear(), month, day);
  // Handle Feb 29 on non-leap years gracefully
  if (month === 1 && day === 29 && nextBday.getMonth() !== 1) {
    nextBday = new Date(now.getFullYear(), 1, 28);
  }
  if (nextBday.getTime() < todayMid.getTime()) {
    nextBday = new Date(now.getFullYear() + 1, month, day);
    if (month === 1 && day === 29 && nextBday.getMonth() !== 1) {
      nextBday = new Date(now.getFullYear() + 1, 1, 28);
    }
  }

  const daysUntilBirthday = Math.round((nextBday.getTime() - todayMid.getTime()) / (1000 * 60 * 60 * 24));
  const isToday = daysUntilBirthday === 0;
  const ageTurning = birthYear ? nextBday.getFullYear() - birthYear : null;

  let bucket: BirthdayRecord['bucket'] = 'upcoming';
  if (isToday) bucket = 'today';
  else if (daysUntilBirthday <= 7) bucket = 'next7';
  else if (daysUntilBirthday <= 30) bucket = 'next30';
  else if (month === now.getMonth()) bucket = 'thisMonth';

  return { birthMonth: month, birthDay: day, isToday, daysUntilBirthday, ageTurning, bucket };
}

export function mapRowsToBirthdays(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): BirthdayRecord[] {
  const cm = config.columnMap;
  return rows
    .map(({ rowNumber, values }) => {
      const customerName = getVal(values, cm, 'customerName', 'Customer Name');
      const mobileNumber = getVal(values, cm, 'mobileNumber', 'Mobile Number');
      const alternateMobile = getVal(values, cm, 'alternateMobile', 'Alternate Mobile');
      const dob = getVal(values, cm, 'dob', 'Date of Birth');
      const email = getVal(values, cm, 'email', 'Email');
      const city = getVal(values, cm, 'city', 'City');
      const remarks = getVal(values, cm, 'remarks', 'Remarks');
      const lastWished = getVal(values, cm, 'lastWished', 'Last Wished');
      const metrics = computeBirthdayMetrics(dob);

      return {
        id: `bday_${rowNumber}_${mobileNumber || customerName}`,
        sheetRowNumber: rowNumber,
        rawRow: values,
        customerName: customerName || 'Unnamed Customer',
        mobileNumber,
        alternateMobile,
        dob,
        email,
        city,
        remarks,
        lastWished,
        ...metrics,
        source: 'sheet' as const,
      };
    })
    .sort((a, b) => (a.daysUntilBirthday ?? 9999) - (b.daysUntilBirthday ?? 9999));
}

/**
 * Combines a Callback Date (YYYY-MM-DD or DD/MM/YYYY) and Callback Time (HH:mm or h:mm AM/PM)
 * into a local epoch timestamp (ms) for accurate 5-minute-before reminder scheduling.
 */
export function parseCallbackTimestamp(dateStr?: string | null, timeStr?: string | null): number | null {
  const dRaw = String(dateStr ?? '').trim();
  const tRaw = String(timeStr ?? '').trim();
  if (!dRaw) return null;

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  const isoMatch = dRaw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]) - 1;
    day = Number(isoMatch[3]);
  } else {
    const parsed = parseIndianDate(dRaw);
    if (parsed) {
      year = parsed.getFullYear();
      month = parsed.getMonth();
      day = parsed.getDate();
    }
  }

  if (year === null || month === null || day === null) return null;

  let hours = 10;
  let minutes = 0;

  if (tRaw) {
    const ampmMatch = tRaw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
    const hmMatch = tRaw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (ampmMatch) {
      hours = Number(ampmMatch[1]);
      minutes = Number(ampmMatch[2]);
      const mer = ampmMatch[3].toUpperCase();
      if (mer === 'PM' && hours < 12) hours += 12;
      if (mer === 'AM' && hours === 12) hours = 0;
    } else if (hmMatch) {
      hours = Number(hmMatch[1]);
      minutes = Number(hmMatch[2]);
    }
  }

  const dt = new Date(year, month, day, hours, minutes, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function normalizeLeadProduct(raw: string): LeadProductCategory {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('motor') || lower.includes('car') || lower.includes('bike') || lower.includes('vehicle')) {
    return 'Motor Insurance';
  }
  if (lower.includes('health') || lower.includes('medi')) {
    return 'Health Insurance';
  }
  if (lower.includes('mutual') || lower.includes('mf') || lower.includes('sip')) {
    return 'Mutual Fund';
  }
  if (lower.includes('term')) {
    return 'Term Insurance';
  }
  if (lower.includes('life') || lower.includes('lic')) {
    return 'Life Insurance';
  }
  const exact = LEAD_PRODUCT_CATEGORIES.find((c) => c.toLowerCase() === lower);
  return exact || 'Other';
}

function normalizeLeadStage(raw: string): LeadStage {
  const lower = raw.trim().toLowerCase();
  const exact = LEAD_STAGES.find((s) => s.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('won') || lower.includes('convert') || lower.includes('issued')) return 'Converted (Won)';
  if (lower.includes('lost') || lower.includes('drop') || lower.includes('cancel')) return 'Lost / Dropped';
  if (lower.includes('quote')) return 'Quote Sent';
  if (lower.includes('callback') || lower.includes('schedul')) return 'Callback Scheduled';
  if (lower.includes('proposal') || lower.includes('doc')) return 'Proposal / Docs';
  if (lower.includes('follow')) return 'Follow-Up';
  if (lower.includes('contact')) return 'Contacted';
  return 'New Lead';
}

export function mapRowsToLeads(
  rows: Array<{ rowNumber: number; values: Record<string, string> }>,
  config: SheetMappingConfig
): LeadRecord[] {
  const cm = config.columnMap;
  return rows.map(({ rowNumber, values }) => {
    const leadId = getVal(values, cm, 'leadId', 'Lead ID') || `LD-${String(rowNumber - 1).padStart(4, '0')}`;
    const createdDate = getVal(values, cm, 'createdDate', 'Created Date');
    const customerName = getVal(values, cm, 'customerName', 'Customer Name');
    const mobileNumber = getVal(values, cm, 'mobileNumber', 'Mobile Number');
    const alternateMobile = getVal(values, cm, 'alternateMobile', 'Alternate Mobile');
    const productCategory = normalizeLeadProduct(getVal(values, cm, 'productCategory', 'Product Category'));
    const stage = normalizeLeadStage(getVal(values, cm, 'stage', 'Lead Stage'));
    const leadSource = getVal(values, cm, 'leadSource', 'Lead Source') || 'Direct';
    const expectedPremium = getVal(values, cm, 'expectedPremium', 'Expected Premium');
    const callbackDate = getVal(values, cm, 'callbackDate', 'Callback Date');
    const callbackTime = getVal(values, cm, 'callbackTime', 'Callback Time');
    const shortNotes = getVal(values, cm, 'shortNotes', 'Short Communication Notes');
    const reminderStatus = getVal(values, cm, 'reminderStatus', 'Reminder Status') || 'Pending';
    const assignedTo = getVal(values, cm, 'assignedTo', 'Assigned To');
    const lastUpdated = getVal(values, cm, 'lastUpdated', 'Last Updated');

    return {
      id: `lead_${rowNumber}_${leadId}`,
      sheetRowNumber: rowNumber,
      rawRow: values,
      leadId,
      createdDate,
      customerName: customerName || 'Unnamed Lead',
      mobileNumber,
      alternateMobile,
      productCategory,
      stage,
      leadSource,
      expectedPremium,
      expectedPremiumNumeric: parseCurrencyNumber(expectedPremium),
      callbackDate,
      callbackTime,
      callbackTimestamp: parseCallbackTimestamp(callbackDate, callbackTime),
      shortNotes,
      reminderStatus,
      assignedTo,
      lastUpdated,
    };
  });
}

/**
 * Builds the unified 360° Customer Database automatically from ALL connected Google Sheets.
 * Deduplicates by normalized 10-digit Indian mobile number (fallback: normalized customer name).
 */
export function buildCustomers360(params: {
  motor: MotorPolicy[];
  health: HealthPolicy[];
  life: LifePolicy[];
  term: GenericPolicy[];
  other: GenericPolicy[];
  claims: ClaimRecord[];
  kyc: KycRecord[];
  birthdays?: BirthdayRecord[];
  customerRows?: Array<{ rowNumber: number; values: Record<string, string> }>;
  customerConfig?: SheetMappingConfig;
}): Customer360[] {
  const map = new Map<string, Customer360>();
  let seq = 1;

  const getOrCreate = (name: string, rawMobile: string, module: SheetModuleKey): Customer360 => {
    const norm = normalizeIndianMobileNumber(rawMobile);
    const key = norm.valid
      ? `mob_${norm.digits10}`
      : `name_${(name || 'unknown').trim().toLowerCase().replace(/\s+/g, '_')}`;

    let existing = map.get(key);
    if (!existing) {
      const custId = `PG-${String(seq++).padStart(4, '0')}`;
      existing = {
        customerId: custId,
        name: name?.trim() || 'Unnamed Customer',
        mobile: norm.valid ? norm.display : rawMobile.trim(),
        normalizedMobile10: norm.valid ? norm.digits10 : '',
        alternateMobile: '',
        email: '',
        dob: '',
        gender: '',
        address: '',
        city: '',
        district: '',
        state: '',
        pinCode: '',
        panStatus: 'Pending',
        aadhaarStatus: 'Pending',
        registrationDate: '',
        status: 'Active',
        motorPolicies: [],
        healthPolicies: [],
        lifePolicies: [],
        termPolicies: [],
        otherPolicies: [],
        claims: [],
        kycRecords: [],
        totalPolicies: 0,
        totalPremium: 0,
        sourceModules: [],
      };
      map.set(key, existing);
    }

    if (name && (existing.name === 'Unnamed Customer' || name.length > existing.name.length)) {
      existing.name = name.trim();
    }
    if (!existing.sourceModules.includes(module)) {
      existing.sourceModules.push(module);
    }
    return existing;
  };

  // Optional Master Customer sheet enrichment
  if (params.customerRows && params.customerConfig) {
    const cm = params.customerConfig.columnMap;
    for (const { values } of params.customerRows) {
      const name = getVal(values, cm, 'customerName', 'Customer Name');
      const mobile = getVal(values, cm, 'mobile', 'Mobile Number');
      const c = getOrCreate(name, mobile, 'customers');
      const sheetCustId = getVal(values, cm, 'customerId', 'Customer ID');
      if (sheetCustId) c.customerId = sheetCustId;
      c.alternateMobile = c.alternateMobile || getVal(values, cm, 'alternateMobile', 'Alternate Mobile');
      c.email = c.email || getVal(values, cm, 'email', 'Email');
      c.dob = c.dob || getVal(values, cm, 'dob', 'Date of Birth');
      c.gender = c.gender || getVal(values, cm, 'gender', 'Gender');
      c.address = c.address || getVal(values, cm, 'address', 'Address');
      c.city = c.city || getVal(values, cm, 'city', 'City');
      c.district = c.district || getVal(values, cm, 'district', 'District');
      c.state = c.state || getVal(values, cm, 'state', 'State');
      c.pinCode = c.pinCode || getVal(values, cm, 'pinCode', 'PIN Code');
      c.registrationDate = c.registrationDate || getVal(values, cm, 'registrationDate', 'Customer Registration Date');
    }
  }

  for (const m of params.motor) {
    const c = getOrCreate(m.customerName, m.primaryMobile, 'motor');
    c.motorPolicies.push(m);
    if (m.alternateMobile && !c.alternateMobile) c.alternateMobile = m.alternateMobile;
    if (m.registrationDate && !c.registrationDate) c.registrationDate = m.registrationDate;
  }

  for (const h of params.health) {
    const c = getOrCreate(h.customerName, h.primaryMobile, 'health');
    c.healthPolicies.push(h);
    if (h.alternateMobile && !c.alternateMobile) c.alternateMobile = h.alternateMobile;
  }

  for (const l of params.life) {
    const c = getOrCreate(l.clientName, l.primaryMobile, 'life');
    c.lifePolicies.push(l);
    if (l.policyHolderEmailId && !c.email) c.email = l.policyHolderEmailId;
    if (l.policyCommencementDate && !c.registrationDate) c.registrationDate = l.policyCommencementDate;
  }

  for (const t of params.term) {
    const c = getOrCreate(t.customerName, t.mobile, 'term');
    c.termPolicies.push(t);
  }

  for (const o of params.other) {
    const c = getOrCreate(o.customerName, o.mobile, 'other');
    c.otherPolicies.push(o);
  }

  for (const cl of params.claims) {
    const c = getOrCreate(cl.customerName, cl.mobileNumber, 'claims');
    c.claims.push(cl);
  }

  for (const k of params.kyc) {
    const c = getOrCreate(k.customerName, k.mobileNumber, 'kyc');
    c.kycRecords.push(k);
    if (k.customerId) c.customerId = k.customerId;
    if (k.panStatus) c.panStatus = k.panStatus;
    else if (k.panNumber) c.panStatus = k.kycStatus || 'Received';
    if (k.aadhaarStatus) c.aadhaarStatus = k.aadhaarStatus;
    else if (k.aadhaarNumber) c.aadhaarStatus = k.kycStatus || 'Received';
  }

  for (const b of params.birthdays ?? []) {
    const c = getOrCreate(b.customerName, b.mobileNumber || b.alternateMobile, 'birthdays');
    if (b.dob && !c.dob) c.dob = b.dob;
    if (b.email && !c.email) c.email = b.email;
    if (b.city && !c.city) c.city = b.city;
    if (b.alternateMobile && !c.alternateMobile) c.alternateMobile = b.alternateMobile;
  }

  return Array.from(map.values())
    .map((c) => {
      const totalPolicies =
        c.motorPolicies.length +
        c.healthPolicies.length +
        c.lifePolicies.length +
        c.termPolicies.length +
        c.otherPolicies.length;

      const totalPremium =
        c.motorPolicies.reduce((s, p) => s + p.renewalPremiumNumeric, 0) +
        c.healthPolicies.reduce((s, p) => s + p.premiumNumeric, 0) +
        c.lifePolicies.reduce((s, p) => s + p.premiumNumeric, 0) +
        c.termPolicies.reduce((s, p) => s + p.premiumNumeric, 0) +
        c.otherPolicies.reduce((s, p) => s + p.premiumNumeric, 0);

      const hasExpiredOrOverdue =
        c.motorPolicies.some((p) => p.expiryBucket === 'expired') ||
        c.healthPolicies.some((p) => p.expiryBucket === 'expired') ||
        c.lifePolicies.some((p) => p.paymentStatusLabel === 'Overdue' || p.inGracePeriod);

      const hasUpcoming =
        c.motorPolicies.some((p) => ['today', 'next7', 'next15', 'next30'].includes(p.expiryBucket)) ||
        c.healthPolicies.some((p) => ['today', 'next7', 'next15', 'next30'].includes(p.expiryBucket)) ||
        c.lifePolicies.some((p) => ['today', 'next7', 'next15', 'next30'].includes(p.dueBucket));

      let status: Customer360['status'] = 'Active';
      if (hasExpiredOrOverdue) status = 'Action Needed';
      else if (hasUpcoming) status = 'Renewal Due';
      else if (totalPolicies === 0) status = 'Inactive';

      return {
        ...c,
        totalPolicies,
        totalPremium,
        status,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createDefaultMappings(): Record<SheetModuleKey, SheetMappingConfig> {
  const keys: SheetModuleKey[] = [
    'motor',
    'health',
    'life',
    'term',
    'motorClaims',
    'healthClaims',
    'claims',
    'kyc',
    'birthdays',
    'leads',
    'other',
    'customers',
  ];
  const result = {} as Record<SheetModuleKey, SheetMappingConfig>;
  for (const key of keys) {
    const map: Record<string, string> = {};
    for (const spec of MODULE_SCHEMAS[key]) {
      map[spec.key] = spec.exactHeader;
    }
    result[key] = {
      module: key,
      enabled: false,
      spreadsheetId: '',
      spreadsheetName: '',
      sheetName: '',
      headerRowIndex: 1,
      detectedHeaders: [],
      formulaColumns: [],
      columnMap: map,
      uniqueIdHeader: MODULE_META[key].defaultUniqueHeader,
      lastSyncedAt: null,
      rowCount: 0,
    };
  }
  return result;
}

/**
 * Recalculates live date-dependent metrics (isToday, daysUntilBirthday, ageTurning, bucket)
 * against today's local calendar date — essential when hydrating cached records on a new day.
 */
export function refreshBirthdayDateMetrics(records: BirthdayRecord[]): BirthdayRecord[] {
  return records
    .map((r) => ({
      ...r,
      ...computeBirthdayMetrics(r.dob),
    }))
    .sort((a, b) => (a.daysUntilBirthday ?? 9999) - (b.daysUntilBirthday ?? 9999));
}

export function refreshMotorDateMetrics(records: MotorPolicy[]): MotorPolicy[] {
  return records.map((m) => {
    const daysRemaining = calculateDaysRemaining(m.expiryDate);
    return {
      ...m,
      daysRemaining,
      expiryBucket: classifyExpiryBucket(daysRemaining),
      policyStatus: getPolicyStatusFromDays(daysRemaining),
    };
  });
}

export function refreshHealthDateMetrics(records: HealthPolicy[]): HealthPolicy[] {
  return records.map((h) => {
    const daysRemaining = calculateDaysRemaining(h.expiryDate || h.endDate);
    return {
      ...h,
      daysRemaining,
      expiryBucket: classifyExpiryBucket(daysRemaining),
      renewalStatus: getPolicyStatusFromDays(daysRemaining),
    };
  });
}

export function refreshLifeDateMetrics(records: LifePolicy[]): LifePolicy[] {
  return records.map((l) => {
    const daysToDueDate = calculateDaysRemaining(l.dueDate);
    const daysToGraceDate = calculateDaysRemaining(l.graceDate);
    const dueBucket = classifyExpiryBucket(daysToDueDate);

    const paidLower = (l.paidNotPaid || '').toLowerCase();
    const isPaid =
      paidLower === 'paid' ||
      (paidLower.includes('paid') && !paidLower.includes('not') && !paidLower.includes('unpaid'));
    const inGracePeriod =
      !isPaid &&
      daysToDueDate !== null &&
      daysToDueDate < 0 &&
      daysToGraceDate !== null &&
      daysToGraceDate >= 0;

    let paymentStatusLabel: LifePolicy['paymentStatusLabel'] = 'Unknown';
    if (isPaid) paymentStatusLabel = 'Paid';
    else if (inGracePeriod) paymentStatusLabel = 'Grace Period';
    else if (daysToGraceDate !== null && daysToGraceDate < 0) paymentStatusLabel = 'Overdue';
    else if (daysToDueDate !== null && daysToDueDate < 0) paymentStatusLabel = 'Overdue';
    else if (l.paidNotPaid) paymentStatusLabel = 'Not Paid';

    return {
      ...l,
      daysToDueDate,
      daysToGraceDate,
      dueBucket,
      inGracePeriod,
      paymentStatusLabel,
    };
  });
}

export function refreshGenericPolicyDateMetrics(records: GenericPolicy[]): GenericPolicy[] {
  return records.map((p) => {
    const daysRemaining = calculateDaysRemaining(p.dueDate || p.maturityDate);
    return {
      ...p,
      daysRemaining,
      expiryBucket: classifyExpiryBucket(daysRemaining),
    };
  });
}

export function refreshClaimDateMetrics(records: ClaimRecord[]): ClaimRecord[] {
  const closedStatuses = ['settled', 'closed', 'rejected'];
  return records.map((c) => {
    const daysToFollowUp = calculateDaysRemaining(c.nextFollowUpDate);
    const isOverdueFollowUp =
      !closedStatuses.includes((c.claimStatus || '').toLowerCase()) &&
      daysToFollowUp !== null &&
      daysToFollowUp < 0;
    return {
      ...c,
      isOverdueFollowUp,
    };
  });
}
