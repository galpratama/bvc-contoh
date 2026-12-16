// Type database mengikuti supabase/schema.sql.
// Formatnya sama dengan hasil `supabase gen types typescript`, jadi nanti
// file ini bisa langsung diganti dengan hasil generate.

export type Database = {
  public: {
    Tables: {
      articles: {
        Row: {
          id: string;
          title: string;
          slug: string;
          excerpt: string | null;
          content: string;
          cover_image: string | null;
          category: string | null;
          tags: string[] | null;
          published: boolean | null;
          published_at: string | null;
          created_at: string | null;
          updated_at: string | null;
          author_id: string | null;
          view_count: number | null;
        };
        Insert: {
          id?: string;
          title: string;
          slug: string;
          excerpt?: string | null;
          content: string;
          cover_image?: string | null;
          category?: string | null;
          tags?: string[] | null;
          published?: boolean | null;
          published_at?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          author_id?: string | null;
          view_count?: number | null;
        };
        Update: {
          id?: string;
          title?: string;
          slug?: string;
          excerpt?: string | null;
          content?: string;
          cover_image?: string | null;
          category?: string | null;
          tags?: string[] | null;
          published?: boolean | null;
          published_at?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          author_id?: string | null;
          view_count?: number | null;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          description?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      increment_view: {
        Args: { article_id: string };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
