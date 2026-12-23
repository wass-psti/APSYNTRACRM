import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export function DataTable({className,...props}:ComponentProps<"table">){return <table className={cn("w-full text-left text-sm",className)} {...props}/>;}
