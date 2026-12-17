"use client";
import dynamic from "next/dynamic";
/** The stadium only exists in the browser. */
export const Play = dynamic(() => import("./Game"), { ssr: false });
