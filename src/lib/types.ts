export const REQUEST_STATUSES = [
  "Submitted",
  "Under review",
  "Backlog",
  "Planned",
  "In progress",
  "Done",
  "Declined",
  "Withdrawn",
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const DEV_STAGES = [
  "none",
  "user_engagement",
  "in_development",
  "testing",
  "live",
] as const;

export type DevStage = (typeof DEV_STAGES)[number];

export const REQUESTER_STAGES = [
  "Submitted",
  "Under review",
  "Backlog",
  "Planned",
  "In Development",
  "Testing",
  "Live",
] as const;

export type RequesterStage = (typeof REQUESTER_STAGES)[number];
export type RequesterDisplayStatus = RequesterStage | "Declined" | "Withdrawn";

export const OPEN_STATUSES: readonly RequestStatus[] = [
  "Submitted",
  "Under review",
  "Backlog",
  "Planned",
  "In progress",
];

export const CLOSED_STATUSES: readonly RequestStatus[] = [
  "Done",
  "Declined",
  "Withdrawn",
];

export const TEAMS = [
  "Ops",
  "Logistics",
  "Finance",
  "BD",
  "HR",
  "Not stated",
] as const;

export type TeamName = (typeof TEAMS)[number];

export const REQUEST_TYPES = ["feature", "data_export"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const DATA_EXPORT_PURPOSES = [
  "Operational Reporting",
  "Strategic analysis",
  "Internal Data Audit",
  "External Reporting (partners/clients/investors)",
] as const;

export const DATA_EXPORT_TYPES = [
  "Farmer profiles",
  "Commodity transactions",
  "Field agent activity",
  "Supply chain logistics",
  "Tree/Seedling data",
  "Financial metrics",
  "HR/Employee data",
  "Shape files of mapped fields",
] as const;

export const DATA_EXPORT_FORMATS = ["Excel", "PDF", "CSV", "Other"] as const;
export type DataExportFormat = (typeof DATA_EXPORT_FORMATS)[number];

export const TIMING_TYPES = [
  "not_estimated",
  "estimate",
  "committed",
  "delivered",
] as const;

export type TimingType = (typeof TIMING_TYPES)[number];

export const COMPLIANCE_STATUSES = [
  "none",
  "review",
  "cleared",
  "blocked",
] as const;

export type ComplianceStatus = (typeof COMPLIANCE_STATUSES)[number];

export const PRIORITIES = [
  "Not yet assigned",
  "Urgent (requested)",
  "Critical",
  "High",
  "Normal",
  "Low",
] as const;

export type PriorityLevel = (typeof PRIORITIES)[number];

export type PersonaRole = "requester" | "stakeholder" | "product";

export const SIGNUP_TEAMS = [
  "Ops",
  "Logistics",
  "Finance",
  "BD",
  "HR",
] as const;
export type SignupTeamName = (typeof SIGNUP_TEAMS)[number];

export const ONBOARDING_DEPARTMENTS = [...SIGNUP_TEAMS, "Product"] as const;
export type OnboardingDepartmentName = (typeof ONBOARDING_DEPARTMENTS)[number];

export interface Persona {
  id: string;
  name: string;
  role: PersonaRole;
  roleLabel: string;
  team: string;
  description: string;
  email?: string;
}

export interface AuthUser extends Persona {
  email: string;
  isActive: boolean;
  canSelectProductManager?: boolean;
  emailNotificationsEnabled?: boolean;
}

export const DEMO_PERSONAS: readonly Persona[] = [
  {
    id: "ops-rashida",
    name: "Rashida",
    role: "requester",
    roleLabel: "Ops Requester",
    team: "Ops",
    description:
      "Submit and track Ops requests, and withdraw your own open requests.",
  },
  {
    id: "logistics-michael",
    name: "Michael Kyei",
    role: "requester",
    roleLabel: "Logistics Requester",
    team: "Logistics",
    description: "Submit, view, and manage Logistics team requests only.",
  },
  {
    id: "finance-senyo",
    name: "Senyo Dordzi",
    role: "requester",
    roleLabel: "Finance Requester",
    team: "Finance",
    description: "Submit and track Finance team requests only.",
  },
  {
    id: "product-sarah",
    name: "Sarah Chen",
    role: "product",
    roleLabel: "Product Team",
    team: "Product",
    description:
      "Full cross-team backlog visibility. Review requests, update status/timing, and log decisions.",
  },
  {
    id: "hr-maame-yaa",
    name: "Maame Yaa",
    role: "requester",
    roleLabel: "HR Requester",
    team: "HR",
    description: "Submit and track HR department requests only.",
  },
  {
    id: "stakeholder-david",
    name: "David Osei",
    role: "stakeholder",
    roleLabel: "Stakeholder / Lead",
    team: "Leadership",
    description:
      "Read-only visibility across all departments to track planned vs. under-review requests.",
  },
];

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

export interface RequestUpdateRecord {
  id: number;
  requestId: string;
  editorName: string;
  editorRole: string;
  actionType: "submitted" | "updated" | "declined" | "withdrawn";
  changes: FieldChange[];
  reason: string;
  createdAt: string;
}

export interface DiscoveryDetails {
  proposed_solution?: string;
  intended_users?: string;
  current_workaround?: string;
  business_impact?: string;
  desired_outcome?: string;
  urgency?: string;
  target_date?: string;
  platform?: string;
  constraints?: string;
  open_questions?: string;
}

export interface FeatureRequestDetails {
  kind: "feature";
  expectedOutcome?: string;
  similarModel?: string;
  consequencesIfNotImplemented?: string;
  requestedTimeline?: string;
  requestedTimelineNote?: string;
}

export interface RequestAttachmentRecord {
  id: string;
  requestId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface DataExportRequestDetails {
  kind: "data_export";
  purposes: string[];
  purposeOther?: string;
  businessJustification: string;
  dataTypes: string[];
  dataTypeOther?: string;
  priorityScale: 1 | 2 | 3 | 4 | 5;
  preferredDueDate: string;
  ultimateDueDate: string;
  moreDetails?: string;
  dataFormat: DataExportFormat;
  dataFormatOther?: string;
  confidentialityAcknowledgements: {
    storedSecurely: boolean;
    deleteWhenDone: boolean;
    noRepurposing: boolean;
    noExternalSharing: boolean;
  };
}

export type RequestIntakeDetails =
  | FeatureRequestDetails
  | DataExportRequestDetails;

export type RequestMessageSenderRole = "requester" | "engineering" | "ai";

export type RequestMessageType =
  | "message"
  | "follow_up_request"
  | "follow_up_response"
  | "ai_summary";

export interface RequestChatParticipant {
  id: string;
  mention: string;
  label: string;
  subtitle: string;
  role: RequestMessageSenderRole;
}

export interface RequestMessageRecord {
  id: string;
  requestId: string;
  senderId: string;
  senderName: string;
  senderRole: RequestMessageSenderRole;
  senderLabel: string;
  body: string;
  messageType: RequestMessageType;
  actionRequired: boolean;
  resolvedAt: string | null;
  attachments: RequestAttachmentRecord[];
  createdAt: string;
}

export interface RequestRecord {
  id: string;
  title: string;
  problem: string;
  requestType: RequestType;
  requestDetails: RequestIntakeDetails | null;
  team: TeamName;
  requesterName: string;
  requesterId: string;
  source: string;
  status: RequestStatus;
  priority: string;
  roadmapLink: string | null;
  timingType: TimingType;
  timingLabel: string | null;
  timingEndDate: string | null;
  nextReviewLabel: string | null;
  nextReviewDate: string | null;
  complianceStatus: ComplianceStatus;
  complianceNote: string | null;
  complianceScreenedBy: string | null;
  complianceScreenedAt: string | null;
  latestUpdateSummary: string;
  latestUpdateAt: string;
  submittedAt: string;
  updatedAt: string;
  conversationId: string | null;
  submissionToken: string | null;
  discoveryDetails: DiscoveryDetails | null;
  devStage: DevStage;
  releasedAt: string | null;
  releaseNote: string | null;
  displacedById: string | null;
  relatedRequestId?: string | null;
  messageCount?: number;
  pendingFollowUpCount?: number;
  needsUpdate: boolean;
  needsUpdateReason: string | null;
  updates: RequestUpdateRecord[];
  attachments: RequestAttachmentRecord[];
}

export interface RequestCounts {
  all: number;
  byStatus: Record<RequestStatus, number>;
  needsUpdate: number;
  compliance: number;
}

export interface RequestsApiResponse {
  requests: RequestRecord[];
  counts: RequestCounts;
  today: string;
}

export interface NotificationRecord {
  id: number;
  requestId: string;
  recipientId: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsApiResponse {
  notifications: NotificationRecord[];
  unreadCount: number;
}
