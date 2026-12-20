"use client"

/**
 * Choix unique présenté en segments (origine d'un lot, unité d'une quantité).
 * Ce sont de vrais boutons radio : le clavier (flèches, Tab) et les lecteurs
 * d'écran fonctionnent sans code en plus. Une option peut être désactivée avec
 * une info-bulle, reprise aussi comme description pour les lecteurs d'écran.
 */

import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export interface OptionSegment<V extends string> {
  valeur: V
  libelle: string
  desactive?: boolean
  /** Explique pourquoi l'option est désactivée. */
  infoBulle?: string
}

interface PropsChoixSegmente<V extends string> {
  /** Préfixe des identifiants et nom du groupe de boutons radio. */
  id: string
  legende: string
  /** Légende vue seulement par les lecteurs d'écran (le libellé est déjà à l'écran). */
  legendeMasquee?: boolean
  options: ReadonlyArray<OptionSegment<V>>
  valeur: V
  onChange: (valeur: V) => void
  className?: string
}

export function ChoixSegmente<V extends string>({
  id,
  legende,
  legendeMasquee = false,
  options,
  valeur,
  onChange,
  className,
}: PropsChoixSegmente<V>) {
  return (
    <TooltipProvider delayDuration={150}>
      <fieldset className={cn("min-w-0", className)}>
        <legend className={legendeMasquee ? "sr-only" : "mb-1.5 text-sm font-medium leading-none"}>{legende}</legend>
        <div className="inline-flex max-w-full flex-wrap rounded-md border border-input bg-background shadow-sm">
          {options.map((option) => {
            const idOption = `${id}-${option.valeur}`
            const segment = (
              <label
                htmlFor={idOption}
                className={cn(
                  "relative flex h-11 cursor-pointer sm:h-9 items-center text-xs font-medium first:rounded-l-md last:rounded-r-md",
                  option.desactive && "cursor-not-allowed opacity-50",
                )}
              >
                <input
                  id={idOption}
                  type="radio"
                  name={id}
                  value={option.valeur}
                  checked={valeur === option.valeur}
                  disabled={option.desactive}
                  aria-describedby={option.infoBulle ? `${idOption}-info` : undefined}
                  onChange={() => onChange(option.valeur)}
                  className="peer sr-only"
                />
                <span className="flex h-full items-center rounded-[inherit] px-3 transition-colors peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1">
                  {option.libelle}
                </span>
              </label>
            )
            return option.infoBulle ? (
              <span key={option.valeur} className="contents">
                <Tooltip>
                  <TooltipTrigger asChild>{segment}</TooltipTrigger>
                  <TooltipContent>{option.infoBulle}</TooltipContent>
                </Tooltip>
                <span id={`${idOption}-info`} className="sr-only">
                  {option.infoBulle}
                </span>
              </span>
            ) : (
              <span key={option.valeur} className="contents">
                {segment}
              </span>
            )
          })}
        </div>
      </fieldset>
    </TooltipProvider>
  )
}
