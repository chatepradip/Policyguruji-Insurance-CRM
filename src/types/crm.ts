export type SheetModuleKey =
  | 'motor'
  | 'health'
  | 'life'
  | 'term'
  | 'claims'
  | 'motorClaims'
  | 'healthClaims'
  | 'kyc'
  | 'birthdays'
  | 'leads'
  | 'other'
  | 'customers';

export type ExpiryBucket =
  | 'expired'
  | 'today'
  | 'next7'
  | 'next15'
  | 'next30'
  | 'future'
  | 'unknown';

export type UserRole = 'Super Admin' | 'Admin' | 'Manager' | 'Staff' | 'Read Only User';

export interface RolePermissions {
  viewCustomers: boolean;
  editCustomers: boolean;
  viewKycDocs: boolean;
  unmaskSensitive: boolean;
  manageClaims: boolean;
  updatePolicies: boolean;
  exportData: boolean;
  manageSheetConnections: boolean;
  manageUsers: boolean;
}

export const ROLE_PERMISSION_MATRIX: Record<UserRole, RolePermissions> = {
  'Super Admin': {
    viewCustomers: true,
    editCustomers: true,
    viewKycDocs: true,
    unmaskSensitive: true,
    manageClaims: true,
    updatePolicies: true,
    exportData: true,
    manageSheetConnections: true,
    manageUsers: true,
  },
  Admin: {
    viewCustomers: true,
    editCustomers: true,
    viewKycDocs: true,
    unmaskSensitive: true,
    manageClaims: true,
    updatePolicies: true,
    exportData: true,
    manageSheetConnections: true,
    manageUsers: false,
  },
  Manager: {
    viewCustomers: true,
    editCustomers: true,
    viewKycDocs: true,
    unmaskSensitive: false,
    manageClaims: true,
    updatePolicies: true,
    exportData: true,
    manageSheetConnections: false,
    manageUsers: false,
  },
  Staff: {
    viewCustomers: true,
    editCustomers: true,
    viewKycDocs: false,
    unmaskSensitive: false,
    manageClaims: true,
    updatePolicies: true,
    exportData: false,
    manageSheetConnections: false,
    manageUsers: false,
  },
  'Read Only User': {
    viewCustomers: true,
    editCustomers: false,
    viewKycDocs: false,
    unmaskSensitive: false,
    manageClaims: false,
    updatePolicies: false,
    exportData: false,
    manageSheetConnections: false,
    manageUsers: false,
  },
};

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  addedAt: string;
}

export interface SheetMappingConfig {
  module: SheetModuleKey;
  enabled: boolean;
  spreadsheetId: string;
  spreadsheetName: string;
  sheetName: string;
  headerRowIndex: number; // 1-based row number in Google Sheets
  detectedHeaders: string[];
  formulaColumns: string[]; // Column headers containing spreadsheet formulas (protected from overwrite)
  columnMap: Record<string, string>; // CRM canonical field key -> Exact Google Sheet column header
  uniqueIdHeader: string;
  lastSyncedAt: string | null;
  rowCount: number;
}

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface SyncErrorLog {
  id: string;
  timestamp: string;
  module: SheetModuleKey | 'system';
  message: string;
  resolved: boolean;
}

export interface SyncConflictItem {
  id: string;
  module: SheetModuleKey;
  policyOrRecordId: string;
  field: string;
  localValue: string;
  remoteValue: string;
  detectedAt: string;
}

export interface DuplicateWarning {
  module: SheetModuleKey;
  identifier: string;
  rowNumbers: number[];
}

export interface MotorPolicy {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  // Exact 20 Motor Google Sheet columns
  expiryDate: string;
  sheetDays: string;
  customerName: string;
  phone: string;
  registrationDate: string;
  manufacturingYear: string;
  registrationNo: string;
  policyNo: string;
  insurer: string;
  productName: string;
  vertical: string;
  renewalPremium: string;
  renewalPremiumNumeric: number;
  viewMoreQuote: string;
  paymentLink: string;
  renewalNoticeUrl: string;
  insurerNotice: string;
  engineNo: string;
  chassisNo: string;
  source: string;
  customerMobile: string;
  // Computed display fields (never overwrite sheet formulas)
  primaryMobile: string; // Customer Mobile -> fallback Phone
  alternateMobile: string;
  daysRemaining: number | null;
  expiryBucket: ExpiryBucket;
  policyStatus: 'Expired' | 'Expires Today' | 'Expiring Soon' | 'Active' | 'Unknown';
}

export interface HealthPolicy {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  // Exact 16 Health Google Sheet columns (Sum Insuard preserved in sheet!)
  expiryDate: string;
  proposerFirstName: string;
  proposerLastName: string;
  customerName: string; // Combined Proposer First Name + Proposer Last Name
  proposerMobile: string;
  policyNo: string;
  company: string;
  premium: string;
  premiumNumeric: number;
  paymentLink: string;
  renewalNotice: string;
  companyRenewalNotice: string;
  endDate: string;
  sumInsured: string; // Mapped from exact sheet header "Sum Insuard"
  sumInsuredNumeric: number;
  planType: string;
  planName: string;
  tenure: string;
  customerPhone: string;
  // Optional extra fields if present in sheet
  familyMembers?: string;
  dob?: string;
  preExistingDisease?: string;
  waitingPeriod?: string;
  portabilityStatus?: string;
  // Computed display fields
  primaryMobile: string; // Proposer Mobile -> fallback Customer Phone
  alternateMobile: string;
  daysRemaining: number | null;
  expiryBucket: ExpiryBucket;
  renewalStatus: 'Expired' | 'Expires Today' | 'Expiring Soon' | 'Active' | 'Unknown';
}

export interface LifePolicy {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  // Exact 25 Life Google Sheet columns
  sheetDays: string;
  src: string;
  policyNo: string;
  productName: string;
  clientName: string;
  premiumAmountWithTax: string;
  premiumNumeric: number;
  suspenseAmount: string;
  paidNotPaid: string;
  policyCommencementDate: string;
  dueDate: string;
  paidToDate: string;
  graceDate: string;
  renewalCollectionMethod: string;
  customerBankAccountNumber: string; // Confidential - masked by default
  customerBankName: string;
  paymentMethodFlagging: string;
  billingFrequency: string;
  siFlag: string;
  clientContact: string;
  policyHolderEmailId: string;
  lgCode: string;
  zbancnum: string;
  agentId: string;
  agentName: string;
  renewalLink: string;
  // Computed display fields (Due Date & Grace Date driven, separate from expiry!)
  primaryMobile: string; // Client Contact
  daysToDueDate: number | null;
  daysToGraceDate: number | null;
  dueBucket: ExpiryBucket;
  inGracePeriod: boolean;
  paymentStatusLabel: 'Paid' | 'Not Paid' | 'Grace Period' | 'Overdue' | 'Unknown';
}

export interface GenericPolicy {
  id: string;
  module: 'term' | 'other';
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  customerName: string;
  mobile: string;
  policyNo: string;
  insurer: string;
  productName: string;
  sumAssured: string;
  premium: string;
  premiumNumeric: number;
  paymentFrequency: string;
  startDate: string;
  maturityDate: string;
  dueDate: string;
  policyStatus: string;
  nomineeDetails: string;
  documentLink: string;
  daysRemaining: number | null;
  expiryBucket: ExpiryBucket;
}

export type ClaimStatus =
  | 'New Claim'
  | 'Claim Intimated'
  | 'Pre-Auth Submitted'
  | 'Pre-Auth Approved'
  | 'Documents Pending'
  | 'Under Process'
  | 'Survey Scheduled'
  | 'Query Raised'
  | 'Discharge / Final Bill'
  | 'Approved'
  | 'Rejected'
  | 'Settled'
  | 'Closed';

export const MOTOR_CLAIM_STATUSES: ClaimStatus[] = [
  'New Claim',
  'Claim Intimated',
  'Survey Scheduled',
  'Documents Pending',
  'Under Process',
  'Query Raised',
  'Approved',
  'Settled',
  'Rejected',
  'Closed',
];

export const HEALTH_CLAIM_STATUSES: ClaimStatus[] = [
  'New Claim',
  'Pre-Auth Submitted',
  'Pre-Auth Approved',
  'Query Raised',
  'Discharge / Final Bill',
  'Documents Pending',
  'Under Process',
  'Approved',
  'Settled',
  'Rejected',
  'Closed',
];

export const CLAIM_STATUSES: ClaimStatus[] = [
  'New Claim',
  'Claim Intimated',
  'Documents Pending',
  'Under Process',
  'Survey Scheduled',
  'Query Raised',
  'Approved',
  'Rejected',
  'Settled',
  'Closed',
];

export interface ClaimRecord {
  id: string;
  sourceModule: 'motorClaims' | 'healthClaims' | 'claims';
  claimCategory: 'motor' | 'health' | 'general';
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  claimId: string;
  customerName: string;
  mobileNumber: string;
  policyNumber: string;
  insuranceCompany: string;
  claimType: string;
  claimRegistrationDate: string;
  dateOfIncident: string;
  claimAmount: string;
  claimAmountNumeric: number;
  claimStatus: string;
  surveyorDetails: string;
  vehicleNumber?: string;
  garageOrHospitalName?: string;
  patientName?: string;
  patientRelation?: string;
  tpaName?: string;
  dischargeDate?: string;
  requiredDocuments: string;
  pendingDocuments: string;
  lastFollowUpDate: string;
  nextFollowUpDate: string;
  settlementAmount: string;
  settlementAmountNumeric: number;
  settlementDate: string;
  claimRemarks: string;
  documentLinks: string;
  isOverdueFollowUp: boolean;
}

export type KycStatus =
  | 'Pending'
  | 'Documents Received'
  | 'Under Verification'
  | 'Verified'
  | 'Rejected'
  | 'Re-upload Required';

export const KYC_STATUSES: KycStatus[] = [
  'Pending',
  'Documents Received',
  'Under Verification',
  'Verified',
  'Rejected',
  'Re-upload Required',
];

export interface KycRecord {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  customerId: string;
  customerName: string;
  mobileNumber: string;
  panNumber: string;
  panStatus: string;
  panDocLink: string;
  aadhaarNumber: string;
  aadhaarStatus: string;
  aadhaarDocLink: string;
  rcBookLink: string;
  drivingLicenceLink: string;
  otherDocLink: string;
  kycStatus: string;
  remarks: string;
  lastUpdated: string;
}

export interface Customer360 {
  customerId: string;
  name: string;
  mobile: string;
  normalizedMobile10: string;
  alternateMobile: string;
  email: string;
  dob: string;
  gender: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  panStatus: string;
  aadhaarStatus: string;
  registrationDate: string;
  status: 'Active' | 'Renewal Due' | 'Action Needed' | 'Inactive';
  motorPolicies: MotorPolicy[];
  healthPolicies: HealthPolicy[];
  lifePolicies: LifePolicy[];
  termPolicies: GenericPolicy[];
  otherPolicies: GenericPolicy[];
  claims: ClaimRecord[];
  kycRecords: KycRecord[];
  totalPolicies: number;
  totalPremium: number;
  sourceModules: SheetModuleKey[];
}

export interface CommunicationLog {
  id: string;
  timestamp: string;
  channel: 'Call' | 'WhatsApp';
  customerName: string;
  mobileNumber: string;
  module: string;
  policyOrClaimId?: string;
  templateTitle?: string;
  messagePreview?: string;
  staffUser: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  role: UserRole;
  action: string;
  module: string;
  recordId: string;
  oldValue: string;
  newValue: string;
}

export type MessageLanguage = 'en' | 'hi' | 'mr';

export type MessageTemplateId =
  | 'motor_renewal'
  | 'motor_expired'
  | 'health_renewal'
  | 'health_expired'
  | 'life_premium'
  | 'life_expired'
  | 'term_premium'
  | 'term_expired'
  | 'policy_expiry'
  | 'claim_followup'
  | 'motor_claim_status'
  | 'health_claim_status'
  | 'kyc_pending'
  | 'policy_issued'
  | 'payment_reminder'
  | 'birthday_wishes'
  | 'lead_callback';

export interface WhatsAppTemplate {
  id: MessageTemplateId;
  title: string;
  category: 'Motor' | 'Health' | 'Life' | 'Term' | 'Claim' | 'KYC' | 'Lead' | 'General';
  body: Record<MessageLanguage, string>;
}

export interface BusinessProfile {
  brandName: string;
  tagline: string;
  website: string;
  phone: string;
  email: string;
  logoUrl: string;
  kycDriveFolderId: string;
  kycDriveFolderName: string;
  autoSyncIntervalMinutes: number;
  renewalReminderDays: number;
}

export interface PendingMutation {
  title: string;
  description: string;
  spreadsheetName: string;
  sheetName: string;
  recordLabel: string;
  changes: Array<{ field: string; oldValue: string; newValue: string }>;
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
}

export interface BirthdayRecord {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  customerName: string;
  mobileNumber: string;
  alternateMobile: string;
  dob: string;
  email: string;
  city: string;
  remarks: string;
  lastWished: string;
  birthMonth: number | null; // 0-11
  birthDay: number | null; // 1-31
  isToday: boolean;
  daysUntilBirthday: number | null;
  ageTurning: number | null;
  bucket: 'today' | 'next7' | 'next30' | 'thisMonth' | 'upcoming' | 'unknown';
  source: 'sheet' | 'crm';
}

export type LeadProductCategory =
  | 'Motor Insurance'
  | 'Health Insurance'
  | 'Life Insurance'
  | 'Mutual Fund'
  | 'Term Insurance'
  | 'Other';

export const LEAD_PRODUCT_CATEGORIES: LeadProductCategory[] = [
  'Motor Insurance',
  'Health Insurance',
  'Life Insurance',
  'Mutual Fund',
  'Term Insurance',
  'Other',
];

export type LeadStage =
  | 'New Lead'
  | 'Contacted'
  | 'Callback Scheduled'
  | 'Quote Sent'
  | 'Follow-Up'
  | 'Proposal / Docs'
  | 'Converted (Won)'
  | 'Lost / Dropped';

export const LEAD_STAGES: LeadStage[] = [
  'New Lead',
  'Contacted',
  'Callback Scheduled',
  'Quote Sent',
  'Follow-Up',
  'Proposal / Docs',
  'Converted (Won)',
  'Lost / Dropped',
];

export const LEAD_SOURCES = [
  'Walk-in',
  'Referral',
  'WhatsApp',
  'Phone Inquiry',
  'Existing Customer',
  'Website',
  'Social Media',
  'Other',
] as const;

export interface LeadRecord {
  id: string;
  sheetRowNumber: number;
  rawRow: Record<string, string>;
  leadId: string;
  createdDate: string;
  customerName: string;
  mobileNumber: string;
  alternateMobile: string;
  productCategory: LeadProductCategory;
  stage: LeadStage;
  leadSource: string;
  expectedPremium: string;
  expectedPremiumNumeric: number;
  callbackDate: string; // YYYY-MM-DD or DD/MM/YYYY
  callbackTime: string; // HH:mm
  callbackTimestamp: number | null; // epoch ms for 5-min reminder comparison
  shortNotes: string;
  reminderStatus: string; // Pending | Alerted | Completed
  assignedTo: string;
  lastUpdated: string;
}

export type NavSection =
  | 'dashboard'
  | 'leads'
  | 'customers'
  | 'policies'
  | 'claims'
  | 'renewals'
  | 'kyc'
  | 'birthdays'
  | 'communication'
  | 'reports'
  | 'settings'
  | 'more';

export type PolicySubTab = 'motor' | 'health' | 'life' | 'term' | 'other';
