// Creates green bar with app name, upload doc button 
import React from 'react';
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";

interface HeaderProps {
  onUploadClick: () => void;
}

export function Header({ onUploadClick }: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary">
              <svg
                className="h-6 w-6 text-primary-foreground"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-semibold text-primary" data-testid="text-app-title">
                FinRAG
              </h1>
              <p className="text-xs text-muted-foreground">Multi-Modal Financial Analysis</p>
            </div>
          </div>

          <Button
            onClick={onUploadClick}
            variant="outline"
            className="gap-2"
            data-testid="button-upload-document"
          >
            <Upload className="h-4 w-4" />
            Upload Document
          </Button>
        </div>
      </div>
    </header>
  );
}
