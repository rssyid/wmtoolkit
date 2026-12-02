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
        /* Semantic Design System Tokens (mendukung modifier opasitas Tailwind v3) */
        canvas: "rgb(var(--bg-canvas-rgb) / <alpha-value>)",
        sidebar: "rgb(var(--bg-sidebar-rgb) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--bg-surface-rgb) / <alpha-value>)",
          hover: "rgb(var(--bg-surface-hover-rgb) / <alpha-value>)",
          active: "rgb(var(--bg-surface-active-rgb) / <alpha-value>)",
          elevated: "rgb(var(--bg-elevated-rgb) / <alpha-value>)",
        },
        ink: {
          primary: "rgb(var(--text-primary-rgb) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary-rgb) / <alpha-value>)",
          muted: "rgb(var(--text-muted-rgb) / <alpha-value>)",
          "on-accent": "rgb(var(--text-on-accent-rgb) / <alpha-value>)",
        },
        brand: {
          DEFAULT: "rgb(var(--accent-primary-rgb) / <alpha-value>)",
          hover: "rgb(var(--accent-primary-hover-rgb) / <alpha-value>)",
          subtle: "rgb(var(--accent-subtle-rgb) / <alpha-value>)",
          "subtle-text": "rgb(var(--accent-subtle-text-rgb) / <alpha-value>)",
          border: "rgb(var(--accent-border-rgb) / <alpha-value>)",
        },
        line: {
          subtle: "rgb(var(--border-subtle-rgb) / <alpha-value>)",
          DEFAULT: "rgb(var(--border-default-rgb) / <alpha-value>)",
          strong: "rgb(var(--border-strong-rgb) / <alpha-value>)",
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
            bg: "rgb(var(--status-neutral-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-neutral-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-neutral-border-rgb) / <alpha-value>)",
            dot: "rgb(var(--status-neutral-dot-rgb) / <alpha-value>)",
          },
          info: {
            bg: "rgb(var(--status-info-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-info-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-info-border-rgb) / <alpha-value>)",
            dot: "rgb(var(--status-info-dot-rgb) / <alpha-value>)",
          },
          success: {
            bg: "rgb(var(--status-success-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-success-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-success-border-rgb) / <alpha-value>)",
            dot: "rgb(var(--status-success-dot-rgb) / <alpha-value>)",
          },
          warning: {
            bg: "rgb(var(--status-warning-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-warning-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-warning-border-rgb) / <alpha-value>)",
            dot: "rgb(var(--status-warning-dot-rgb) / <alpha-value>)",
          },
          danger: {
            bg: "rgb(var(--status-danger-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-danger-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-danger-border-rgb) / <alpha-value>)",
            dot: "rgb(var(--status-danger-dot-rgb) / <alpha-value>)",
          },
          planned: {
            bg: "rgb(var(--status-neutral-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-neutral-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-neutral-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-neutral-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-neutral-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-neutral-border-rgb) / <alpha-value>)",
          },
          inProgress: {
            bg: "rgb(var(--status-info-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-info-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-info-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-info-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-info-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-info-border-rgb) / <alpha-value>)",
          },
          onHold: {
            bg: "rgb(var(--status-warning-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-warning-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-warning-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-warning-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-warning-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-warning-border-rgb) / <alpha-value>)",
          },
          completed: {
            bg: "rgb(var(--status-success-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-success-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-success-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-success-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-success-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-success-border-rgb) / <alpha-value>)",
          },
          rejected: {
            bg: "rgb(var(--status-danger-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-danger-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-danger-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-danger-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-danger-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-danger-border-rgb) / <alpha-value>)",
          },
          pending: {
            bg: "rgb(var(--status-warning-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--status-warning-text-rgb) / <alpha-value>)",
            border: "rgb(var(--status-warning-border-rgb) / <alpha-value>)",
            darkBg: "rgb(var(--status-warning-bg-rgb) / <alpha-value>)",
            darkText: "rgb(var(--status-warning-text-rgb) / <alpha-value>)",
            darkBorder: "rgb(var(--status-warning-border-rgb) / <alpha-value>)",
          },
        },

        /* Semantic Priority Tokens */
        priority: {
          urgent: {
            bg: "rgb(var(--priority-urgent-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--priority-urgent-text-rgb) / <alpha-value>)",
            border: "rgb(var(--priority-urgent-border-rgb) / <alpha-value>)",
            icon: "rgb(var(--priority-urgent-icon-rgb) / <alpha-value>)",
          },
          high: {
            bg: "rgb(var(--priority-high-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--priority-high-text-rgb) / <alpha-value>)",
            border: "rgb(var(--priority-high-border-rgb) / <alpha-value>)",
            icon: "rgb(var(--priority-high-icon-rgb) / <alpha-value>)",
          },
          normal: {
            bg: "rgb(var(--priority-normal-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--priority-normal-text-rgb) / <alpha-value>)",
            border: "rgb(var(--priority-normal-border-rgb) / <alpha-value>)",
            icon: "rgb(var(--priority-normal-icon-rgb) / <alpha-value>)",
          },
          low: {
            bg: "rgb(var(--priority-low-bg-rgb) / <alpha-value>)",
            text: "rgb(var(--priority-low-text-rgb) / <alpha-value>)",
            border: "rgb(var(--priority-low-border-rgb) / <alpha-value>)",
            icon: "rgb(var(--priority-low-icon-rgb) / <alpha-value>)",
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
