/* ============================================================
   React shorthands
   ------------------------------------------------------------
   The site uses the React UMD build with plain createElement calls
   (no JSX / no build step), so these aliases keep the code short.
   Loaded before every other script that needs them.
   ============================================================ */

var useState = React.useState,
    useEffect = React.useEffect,
    useRef = React.useRef,
    useMemo = React.useMemo,
    h = React.createElement;
