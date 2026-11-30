import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        /* Semantic Design System Tokens */
        canvas: "var(--bg-canvas)",
        sidebar: "var(--bg-sidebar)",
        surface: {
          DEFAULT: "var(--bg-surface)",
          hover: "var(--bg-surface-hover)",
          active: "var(--bg-surface-active)",
          elevated: "var(--bg-elevated)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          "on-accent": "var(--text-on-accent)",
        },
        brand: {
          DEFAULT: "var(--accent-primary)",
          hover: "var(--accent-primary-hover)",
          subtle: "var(--accent-subtle)",
          "subtle-text": "var(--accent-subtle-text)",
          border: "var(--accent-border)",
        },
        line: {
          subtle: "var(--border-subtle)",
          DEFAULT: "var(--border-default)",
          strong: "var(--border-strong)",
        },

        /* Compatibility HSL Tokens for existing pages */
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },

        /* Semantic Status Tokens + Compatibility Keys */
        status: {
          neutral: {
            bg: "var(--status-neutral-bg)",
            text: "var(--status-neutral-text)",
            border: "var(--status-neutral-border)",
            dot: "var(--status-neutral-dot)",
          },
          info: {
            bg: "var(--status-info-bg)",
            text: "var(--status-info-text)",
            border: "var(--status-info-border)",
            dot: "var(--status-info-dot)",
          },
          success: {
            bg: "var(--status-success-bg)",
            text: "var(--status-success-text)",
            border: "var(--status-success-border)",
            dot: "var(--status-success-dot)",
          },
          warning: {
            bg: "var(--status-warning-bg)",
            text: "var(--status-warning-text)",
            border: "var(--status-warning-border)",
            dot: "var(--status-warning-dot)",
          },
          danger: {
            bg: "var(--status-danger-bg)",
            text: "var(--status-danger-text)",
            border: "var(--status-danger-border)",
            dot: "var(--status-danger-dot)",
          },
          planned: {
            bg: "var(--status-neutral-bg)",
            text: "var(--status-neutral-text)",
            border: "var(--status-neutral-border)",
            darkBg: "var(--status-neutral-bg)",
            darkText: "var(--status-neutral-text)",
            darkBorder: "var(--status-neutral-border)",
          },
          inProgress: {
            bg: "var(--status-info-bg)",
            text: "var(--status-info-text)",
            border: "var(--status-info-border)",
            darkBg: "var(--status-info-bg)",
            darkText: "var(--status-info-text)",
            darkBorder: "var(--status-info-border)",
          },
          onHold: {
            bg: "var(--status-warning-bg)",
            text: "var(--status-warning-text)",
            border: "var(--status-warning-border)",
            darkBg: "var(--status-warning-bg)",
            darkText: "var(--status-warning-text)",
            darkBorder: "var(--status-warning-border)",
          },
          completed: {
            bg: "var(--status-success-bg)",
            text: "var(--status-success-text)",
            border: "var(--status-success-border)",
            darkBg: "var(--status-success-bg)",
            darkText: "var(--status-success-text)",
            darkBorder: "var(--status-success-border)",
          },
          rejected: {
            bg: "var(--status-danger-bg)",
            text: "var(--status-danger-text)",
            border: "var(--status-danger-border)",
            darkBg: "var(--status-danger-bg)",
            darkText: "var(--status-danger-text)",
            darkBorder: "var(--status-danger-border)",
          },
          pending: {
            bg: "var(--status-warning-bg)",
            text: "var(--status-warning-text)",
            border: "var(--status-warning-border)",
            darkBg: "var(--status-warning-bg)",
            darkText: "var(--status-warning-text)",
            darkBorder: "var(--status-warning-border)",
          },
        },

        /* Semantic Priority Tokens */
        priority: {
          urgent: {
            bg: "var(--priority-urgent-bg)",
            text: "var(--priority-urgent-text)",
            border: "var(--priority-urgent-border)",
            icon: "var(--priority-urgent-icon)",
          },
          high: {
            bg: "var(--priority-high-bg)",
            text: "var(--priority-high-text)",
            border: "var(--priority-high-border)",
            icon: "var(--priority-high-icon)",
          },
          normal: {
            bg: "var(--priority-normal-bg)",
            text: "var(--priority-normal-text)",
            border: "var(--priority-normal-border)",
            icon: "var(--priority-normal-icon)",
          },
          low: {
            bg: "var(--priority-low-bg)",
            text: "var(--priority-low-text)",
            border: "var(--priority-low-border)",
            icon: "var(--priority-low-icon)",
          },
        },
      },
      spacing: {
        sidebar: "var(--sidebar-width)",
        "sidebar-collapsed": "var(--sidebar-collapsed-width)",
        topbar: "var(--topbar-height)",
        toolbar: "var(--toolbar-height)",
        row: "var(--row-height)",
      },
      borderRadius: {
        xs: "4px",
        sm: "4px",
        md: "6px",
        lg: "8px",
      },
      boxShadow: {
        elevated: "var(--shadow-elevated)",
        drawer: "var(--shadow-drawer)",
      },
    },
  },
  plugins: [],
};

export default config;
