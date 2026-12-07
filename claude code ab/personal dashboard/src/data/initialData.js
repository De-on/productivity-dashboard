// Starter seed for a fresh dashboard. This only seeds the cloud the very first
// time (when Supabase is empty); after that your real data takes over.
// Edit, rename, recolour, or delete everything — it's yours.
export const initialData = {
  personal: {
    label: "Personal",
    color: "#FF8A3D",
    sections: [
      {
        id: "life",
        title: "Life Admin",
        items: [
          { id: 1, status: "todo", task: "Tap me to edit — set a due date, time and duration", duration: "30 min", note: "Times show up on the Daily calendar", dueDate: "", time: "" },
          { id: 2, status: "todo", task: "Drag me between board columns to change status", duration: "", note: "", dueDate: "", time: "" },
        ],
      },
      {
        id: "ideas",
        title: "Ideas & Someday",
        items: [
          { id: 3, status: "todo", task: "Jot a someday idea here", duration: "", note: "", dueDate: "", time: "" },
        ],
      },
    ],
  },
  work: {
    label: "Work",
    color: "#FFB627",
    sections: [
      {
        id: "projects",
        title: "Projects",
        items: [
          { id: 4, status: "wip", task: "Example task in progress", duration: "2 h", note: "", dueDate: "", time: "" },
          { id: 5, status: "done", task: "Example completed task", duration: "", note: "", dueDate: "", time: "" },
        ],
      },
    ],
  },
};
