export interface ApiProjectLink {
    url: string;
    label: string;
}

export interface DemoAccount {
    role?: string;
    identifier: string;
    secret?: string;
    note?: string;
}

export interface DemoAccess {
    enabled: boolean;
    type?: 'credentials' | 'sso' | 'wallet' | 'pin' | 'direct' | 'custom' | 'other' | (string & {});
    url?: string;
    accounts?: DemoAccount[];
    notice?: string;
}

export interface ApiProject {
    id: string;
    title: string;
    description: string;
    web_profile: {
        is_highlighted: boolean;
        data: {
            slug: string;
            stack: string[];
            accent: string;
            images: string[];
            content: string;
            links: ApiProjectLink[];
            cover_image?: string;
            project_type: 'production' | 'client_work' | 'side_project' | 'open_source';
            demo_access?: DemoAccess;
        };
    };
}

export interface Project {
    id: string;
    slug: string;
    name: string;
    desc: string;
    stack: string[];
    accent: string;
    images: string[];
    content: string;
    links: ApiProjectLink[];
    is_highlighted: boolean;
    cover_image?: string;
    project_type: 'production' | 'client_work' | 'side_project' | 'open_source';
    demo_access?: DemoAccess;
}

export interface ApiSettings {
    available_for_work: string;
    profile_name: string;
    profile_bio: string;
    profile_location: string;
    profile_email: string;
    profile_display_name?: string;
    profile_title?: string;
    profile_website?: string;
}

export interface ApiStats {
    years_exp: string;
    total_projects: number;
    prod_apps: number;
    open_source: number;
}

export interface ExperienceWebProfile {
    date: string;
    accent: string;
    company: string;
    logo_url?: string | null;
    website?: string | null;
}

export interface Experience {
    title: string;
    description: string;
    web_profile: {
        data: ExperienceWebProfile;
    };
}

export interface Social {
    name: string;
    user: string;
    href: string;
    iconUrl: string;
}

export interface MasterSkillItem {
    id: string;
    key: string;
    value: string;
    metadata: {
        icon: string;
        category: string;
    };
    order: number;
}

export interface SkillGroup {
    category: string;
    items: MasterSkillItem[];
}

export interface ApiSocial {
    title: string;
    web_profile: {
        data: {
            href: string;
            user: string;
            icon_url: string;
        };
    };
}

export interface WakatimeLanguage {
    name: string;
    percent: number;
}

export interface WakatimeStats {
    languages: WakatimeLanguage[];
    human_readable_total_including_other_language: string;
    human_readable_daily_average: string;
}

export interface PaginationMeta {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export interface PaginationLinks {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
}

export interface PaginatedResponse<T> {
    data: T[];
    meta: PaginationMeta;
    links?: PaginationLinks;
}

export interface PostListItem {
    id: string;
    title: string;
    slug: string;
    short_code: string;
    excerpt: string | null;
    cover_image: string | null;
    tags: string[];
    published_at: string;
    reading_time: number | null;
}

export interface Post extends PostListItem {
    body: string;
    meta_title: string | null;
    meta_description: string | null;
}

export interface ApiCertificate {
    id: string;
    title: string;
    description: string;
    is_active: number;
    order: number;
    web_profile: {
        data: {
            slug: string;
            issuer: string;
            issued_at: string;
            expired_at: string | null;
            credential_id: string | null;
            credential_url: string | null;
            category: string | null;
            file_url: string | null;
            file_type: "pdf" | "image" | null;
        };
    };
}

export type LegalDocType = "privacy-policy" | "terms-of-service" | "data-deletion" | "support" | string;

export interface AppLegal {
    id: number;
    app_name: string;
    app_slug: string;
    type: LegalDocType;
    title: string;
    content: string;
    effective_date: string | null;
    updated_at: string;
}

