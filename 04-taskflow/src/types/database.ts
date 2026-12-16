// Tipe skema database, ditulis manual mengikuti supabase/migrations/001_tasks.sql.
// Bisa diganti hasil `supabase gen types typescript --project-id <id>` kapan saja.

export type TaskPriority = "low" | "medium" | "high";

export type Database = {
  public: {
    Tables: {
      tasks: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          priority: TaskPriority;
          due_date: string | null;
          category: string | null;
          is_done: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title: string;
          description?: string | null;
          priority?: TaskPriority;
          due_date?: string | null;
          category?: string | null;
          is_done?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          description?: string | null;
          priority?: TaskPriority;
          due_date?: string | null;
          category?: string | null;
          is_done?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { task_priority: TaskPriority };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Task = Database["public"]["Tables"]["tasks"]["Row"];
