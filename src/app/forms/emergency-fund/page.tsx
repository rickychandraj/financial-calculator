"use client";

import React, {useEffect, useRef, useState} from "react";
import {useLanguage} from "@/lib/i18n";
import {formatNumber as formatAmount} from "@/lib/calc/finance";
import {emergencyFundRange} from "@/lib/calc/emergency";
import {CalcHeader, CalcProgress, CalcField, CalcOptions, CalcRing} from "@/components/calc";
import {CalcBiodata} from "@/components/calc/biodata";
import {emergencyAnswers, leadPayload, statsPayload, submit, type Biodata} from "@/lib/calc/submission";
import {downloadResultPdf} from "@/lib/calc/pdf";

type CalcQuestion = {
    id: number;
    text: string;
    subtext?: string;
    type: string;
    suffix?: string;
    placeholder?: string;
    prefix?: string;
    options?: { value: string; display: string }[];
};

const EmergencyFundForm = () => {
    const {t, lang} = useLanguage();
    const ef = t.emergencyFund;
    const [stepIndex, setStepIndex] = useState(0);
    // Name from the optional details form under the result, used in the PDF title.
    const [leadName, setLeadName] = useState("");
    const lastStats = useRef("");
    const resultRef = useRef<HTMLDivElement | null>(null);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [pdfError, setPdfError] = useState(false);
    const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [emergencyFund, setEmergencyFund] = useState("");
    const [minEmergencyFund, setMinEmergencyFund] = useState(0);
    const [isResultReady, setIsResultReady] = useState(false);
    const [answers, setAnswers] = useState<Record<number, any>>({
        1: null, // total income
        2: null, // dependents
        3: null, // status
        4: null, // total expense
        5: null, // current emergency fund collected
        100: null, // total children
        101: null, // total income of partner
        102: null, // total dependents of partner
    });

    const questions = [
        {
            id: 1,
            text: ef.q1.text,
            subtext: ef.q1.subtext,
            type: "currency",
            suffix: ef.q1.suffix,
            placeholder: ef.q1.placeholder,
            prefix: "Rp"
        },
        {
            id: 2,
            text: ef.q2.text,
            subtext: ef.q2.subtext,
            type: "number",
            suffix: ef.q2.suffix,
            placeholder: ef.q2.placeholder,
        },
        {
            id: 3,
            text: ef.q3.text,
            type: "select",
            options: [
                {value: "single", display: ef.q3.options.single},
                {value: "married", display: ef.q3.options.married},
                {value: "divorced", display: ef.q3.options.divorced},
                {value: "widowed", display: ef.q3.options.widowed},
            ]
        },
        {
            id: 4,
            text: ef.q4.text,
            subtext: ef.q4.subtext,
            type: "currency",
            placeholder: ef.q4.placeholder,
            prefix: "Rp"
        },
        {
            id: 5,
            text: ef.q5.text,
            subtext: ef.q5.subtext,
            type: "currency",
            placeholder: ef.q5.placeholder,
            prefix: "Rp",
        },
    ];

    // Follow-up questions for status 3, each shown on its own page.
    const kidsQuestion = {
        id: 100,
        text: ef.q3.kids.text,
        type: "number",
        suffix: ef.q3.kids.suffix,
        placeholder: ef.q3.kids.placeholder,
    };
    const partnerIncomeQuestion = {
        id: 101,
        text: ef.q3.partnerIncome.text,
        type: "currency",
        placeholder: ef.q3.partnerIncome.placeholder,
        prefix: "Rp",
    };
    const partnerDependentsQuestion = {
        id: 102,
        text: ef.q3.partnerDependents.text,
        subtext: ef.q3.partnerDependents.subtext,
        type: "number",
        suffix: ef.q3.partnerDependents.suffix,
        placeholder: ef.q3.partnerDependents.placeholder,
    };

    // Rp10.000.000 in Indonesian, Rp10,000,000 in English.
    const formatNumber = (num) => formatAmount(num, lang);

    useEffect(() => {
        setEmergencyFund("");

        const monthlyIncome: any = answers[1] ? Number(answers[1]) : null;
        const totalDependents = answers[2] ? Number(answers[2]) : null;
        const status = answers[3] ? answers[3] : null;
        const monthlyExpense: any = answers[4] ? Number(answers[4]) : null;
        const currentEmergencyFund = answers[5] ? Number(answers[5]) : null;

        const totalKids = answers[100] ? Number(answers[100]) : 0;
        const totalPartnerIncome = answers[101] ? Number(answers[101]) : 0;
        const totalPartnerDependents = answers[102] ? Number(answers[102]) : 0;

        if (
            monthlyIncome === null
            || totalDependents === null
            || status === null
            || monthlyExpense === null
            || currentEmergencyFund === null
        ) {
            return;
        }

        const range = emergencyFundRange({
            status,
            income: monthlyIncome,
            expense: monthlyExpense,
            dependents: totalDependents,
            kids: totalKids,
            partnerIncome: totalPartnerIncome,
            partnerDependents: totalPartnerDependents,
        });
        setEmergencyFund(`Rp${formatNumber(range.min)} - Rp${formatNumber(range.max)}`);
        setMinEmergencyFund(range.min);

        setIsResultReady(true);
    }, [answers, emergencyFund, lang]);

    const handleInputChange = (questionId, value) => {
        // Remove existing separators and validate input
        const numericValue = value.replace(/,/g, "");

        // Check if it"s a valid number
        if (numericValue === "" || /^\d*\.?\d*$/.test(numericValue)) {
            setAnswers(prev => ({
                ...prev,
                [questionId]: numericValue,
            }));
        } else {
            setAnswers(prev => ({
                ...prev,
                [questionId]: value,
            }));
        }

        if (questionId === 3 && value === "single") {
            setAnswers(prev => ({
                ...prev,
                [100]: null,
            }));
            setAnswers(prev => ({
                ...prev,
                [101]: null,
            }));
            setAnswers(prev => ({
                ...prev,
                [102]: null,
            }));
        }

        if (questionId === 3 && (value === "divorced" || value === "widowed")) {
            setAnswers(prev => ({
                ...prev,
                [101]: null,
            }));
            setAnswers(prev => ({
                ...prev,
                [102]: null,
            }));
        }
    };

    const handleGetResult = () => {
        setStepIndex(totalSteps);
    }

    const calculateResults = () => {
        const monthlyIncome: any = answers[1] ? Number(answers[1]) : null;
        const totalDependents = answers[2] ? Number(answers[2]) : null;
        const status = answers[3] ? answers[3] : null;
        const monthlyExpense: any = answers[4] ? Number(answers[4]) : null;
        const currentEmergencyFund = answers[5] ? Number(answers[5]) : null;

        const isSandwichGeneration = totalDependents ? Number(totalDependents) > 0 : null;

        const totalKids = answers[100] ? Number(answers[100]) : 0;
        const totalPartnerIncome = answers[101] ? Number(answers[101]) : 0;
        const totalPartnerDependents = answers[102] ? Number(answers[102]) : 0;

        const isPartnerSandwichGeneration = status === "married" && totalPartnerDependents > 0;
        // Same rule as emergencyFundRange: a married couple counts as sandwich if either partner supports others.
        const isHouseholdSandwich = isSandwichGeneration || isPartnerSandwichGeneration;
        const isHavingKids = totalKids && (totalKids > 0);

        const totalMonthlyIncome = monthlyIncome + totalPartnerIncome;

        let descriptionTemp = ""
        let additionalDescription = ""

        if (status == "single") {
            if (isSandwichGeneration) {
                // descriptionTemp = "Saran Mama berUANG: Kamu setidaknya harus memiliki dana darurat 3-6x dari pendapatan bulanan kamu"
                descriptionTemp = ef.advice.singleDependents
                if (monthlyIncome < monthlyExpense) {
                    additionalDescription = ef.advice.raiseIncome
                }
            } else {
                // descriptionTemp = "Saran Mama berUANG: Kamu setidaknya harus memiliki dana darurat 3x pengeluaran bulanan - 6x pengeluaran bulanan kamu. "
                descriptionTemp = ef.advice.singleNoDependents
                if (monthlyIncome < monthlyExpense) {
                    additionalDescription = ef.advice.raiseIncome
                }
            }
        } else {
            if (isHavingKids) {
                if (isHouseholdSandwich) {
                    descriptionTemp = ef.advice.kidsDependents
                    if (monthlyIncome < monthlyExpense) {
                        additionalDescription = ef.advice.raiseIncome
                    }
                } else {
                    descriptionTemp = ef.advice.kidsNoDependents
                    if (monthlyIncome < monthlyExpense) {
                        additionalDescription = ef.advice.raiseIncome
                    }
                }
            } else {
                if (isHouseholdSandwich) {
                    descriptionTemp = ef.advice.noKidsDependents
                    if (monthlyIncome < monthlyExpense) {
                        additionalDescription = ef.advice.raiseIncome
                    }
                } else {
                    descriptionTemp = ef.advice.noKidsNoDependents
                    if (monthlyIncome < monthlyExpense) {
                        additionalDescription = ef.advice.raiseIncome
                    }
                }
            }
        }

        return {
            description: (
                <ul>
                    <li>{descriptionTemp}</li>
                    {additionalDescription && <li>{additionalDescription}</li>}
                </ul>
            )
        }
    }

    const status = answers[3];
    const hasKidsField = status === "married" || status === "divorced" || status === "widowed";
    const steps: CalcQuestion[] = [
        questions[0],
        questions[1],
        questions[2],
        ...(hasKidsField ? [kidsQuestion] : []),
        ...(status === "married" ? [partnerIncomeQuestion, partnerDependentsQuestion] : []),
        questions[3],
        questions[4],
    ];
    const totalSteps = steps.length;
    const atEnd = stepIndex >= totalSteps;
    const isDone = atEnd;
    const question = isDone ? null : steps[stepIndex];
    const isLastStep = stepIndex === totalSteps - 1;
    const canGoNext = !!question && !!answers[question.id];

    const goNext = () => {
        if (!canGoNext) return;
        if (isLastStep) {
            if (isResultReady) handleGetResult();
            return;
        }
        setStepIndex(prev => prev + 1);
    };
    const goPrevious = () => {
        if (advanceTimer.current) clearTimeout(advanceTimer.current);
        setStepIndex(prev => Math.max(prev - 1, 0));
    };
    // Picking an option moves straight on to the next question.
    const handleSelect = (questionId, value) => {
        handleInputChange(questionId, value);
        if (advanceTimer.current) clearTimeout(advanceTimer.current);
        advanceTimer.current = setTimeout(() => setStepIndex(prev => prev + 1), 300);
    };

    const savedNow = Number(answers[5]) || 0;
    const isCovered = answers[5] > minEmergencyFund;

    // Anonymous statistics: sent once per set of answers when the questions are finished.
    useEffect(() => {
        if (!atEnd) return;
        const payload = statsPayload(emergencyAnswers(answers), lang);
        const key = JSON.stringify(payload.answers);
        if (key === lastStats.current) return;
        lastStats.current = key;
        void submit(payload);
    }, [atEnd, answers, lang]);

    useEffect(() => {
        if (atEnd) window.scrollTo({top: 0});
    }, [atEnd]);

    // Sending the details opens the full plan (summary, saving target and PDF).
    const handleBiodataSubmit = async (form: Biodata, website: string) => {
        const ok = await submit(leadPayload(emergencyAnswers(answers), lang, form, website));
        if (ok) setLeadName(form.name.trim());
        return ok;
    };

    const downloadPdf = async () => {
        const el = resultRef.current;
        if (!el || pdfBusy) return;
        setPdfBusy(true);
        setPdfError(false);
        try {
            await downloadResultPdf({
                element: el,
                title: ef.title,
                name: leadName,
                lang,
                filename: lang === "id" ? "dana-darurat-mama-beruang.pdf" : "emergency-fund-mama-beruang.pdf",
            });
        } catch {
            setPdfError(true);
        } finally {
            setPdfBusy(false);
        }
    };

    // The range and the advice are always shown; the full plan opens once the form is sent.
    const unlocked = leadName !== "";
    const gapNow = Math.max(minEmergencyFund - savedNow, 0);
    // Monthly saving target, rounded up to the next Rp1.000.
    const perMonth = (months: number) => Math.ceil(gapNow / months / 1000) * 1000;

    return (
        <div className="home-page calc-page">
            <CalcHeader backHref={"/"}/>
            <main className={`calc-main${isDone ? "" : " is-question"}`}>
                <CalcProgress
                    title={ef.title}
                    step={atEnd ? totalSteps : stepIndex + 1}
                    total={totalSteps}
                    done={atEnd}
                />

                {!atEnd && question && (
                    <div className="calc-qgrid">
                        <section
                            key={question.id}
                            className="calc-glass calc-qcard"
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    goNext();
                                }
                            }}
                        >
                            <span className="home-eyebrow">{t.calc.question} {stepIndex + 1}</span>
                            <div className="calc-qhead">
                                <h1 className="home-serif calc-qtitle">{question.text}</h1>
                                {question.subtext && <p className="calc-qsub">{question.subtext}</p>}
                            </div>

                            {question.type === "currency" && (
                                <CalcField
                                    currency
                                    label={question.text}
                                    prefix={question.prefix}
                                    suffix={question.suffix}
                                    placeholder={question.placeholder}
                                    value={answers[question.id] || ""}
                                    onChange={(e) => handleInputChange(question.id, e.target.value)}
                                />
                            )}
                            {question.type === "number" && (
                                <CalcField
                                    label={question.text}
                                    suffix={question.suffix}
                                    placeholder={question.placeholder}
                                    value={answers[question.id] || ""}
                                    onChange={(e) => handleInputChange(question.id, e.target.value)}
                                />
                            )}
                            {question.type === "select" && (
                                <CalcOptions
                                    label={question.text}
                                    options={question.options ?? []}
                                    value={answers[question.id]}
                                    onSelect={(value) => handleSelect(question.id, value)}
                                />
                            )}

                        </section>
                        <div className="calc-nav">
                            <button
                                type="button"
                                className="calc-btn-glass"
                                disabled={stepIndex === 0}
                                onClick={goPrevious}
                            >
                                ← {t.calc.previous}
                            </button>
                            {question.type !== "select" && (
                                <button
                                    type="button"
                                    className="calc-btn"
                                    disabled={!canGoNext || (isLastStep && !isResultReady)}
                                    onClick={goNext}
                                >
                                    {isLastStep ? t.calc.finish : `${t.calc.next} →`}
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {isDone && (
                    <>
                        <div ref={resultRef} className="calc-result-capture">
                        <section className="calc-hero">
                            <div className="calc-hero-copy">
                                <span className="home-eyebrow">{ef.title}</span>
                                <span className="calc-hero-label">{ef.result.need}</span>
                                <h1 className="home-serif calc-hero-big">{emergencyFund}</h1>
                            </div>
                            {unlocked && minEmergencyFund > 0 && (
                                <CalcRing
                                    ratio={savedNow / minEmergencyFund}
                                    title={t.calc.alreadySaved}
                                    caption={t.calc.ofMinimum}
                                    note={`Rp${formatNumber(savedNow)} / Rp${formatNumber(minEmergencyFund)}`}
                                />
                            )}
                        </section>

                        <div className="calc-rgrid">
                            <section className="calc-glass calc-section">
                                <h2 className="home-serif">{ef.result.description}</h2>
                                {isResultReady && calculateResults().description}
                            </section>
                            {unlocked && (
                            <section className="calc-glass calc-section">
                                <h2 className="home-serif">{ef.result.summary}</h2>
                                <div>
                                    <div className="calc-row">
                                        <span>{ef.result.income}</span>
                                        <strong>{`Rp${formatNumber(Number(answers[1]) + Number(answers[101]))}`}</strong>
                                    </div>
                                    <div className="calc-row">
                                        <span>{ef.result.expense}</span>
                                        <strong>{`Rp${formatNumber(answers[4])}`}</strong>
                                    </div>
                                    <div className="calc-row">
                                        <span>{ef.result.saved}</span>
                                        <strong>{`Rp${formatNumber(answers[5])}`}</strong>
                                    </div>
                                    <div className="calc-row">
                                        <span>{ef.result.gap}</span>
                                        <strong className={isCovered ? "is-ok" : "is-short"}>
                                            {isCovered ? ef.result.covered : `${ef.result.shortPrefix}Rp${formatNumber(minEmergencyFund - answers[5])}${ef.result.shortSuffix}`}
                                        </strong>
                                    </div>
                                </div>
                            </section>
                            )}
                            {unlocked && (
                                <section className="calc-glass calc-section">
                                    <h2 className="home-serif">{ef.plan.title}</h2>
                                    {gapNow > 0 ? (
                                        <div>
                                            <p>{ef.plan.intro}</p>
                                            <div className="calc-row">
                                                <span>{ef.plan.sixMonths}</span>
                                                <strong>{`Rp${formatNumber(perMonth(6))}${ef.plan.perMonth}`}</strong>
                                            </div>
                                            <div className="calc-row">
                                                <span>{ef.plan.twelveMonths}</span>
                                                <strong>{`Rp${formatNumber(perMonth(12))}${ef.plan.perMonth}`}</strong>
                                            </div>
                                        </div>
                                    ) : (
                                        <p>{ef.plan.reached}</p>
                                    )}
                                </section>
                            )}
                        </div>
                        </div>

                        {!unlocked && <CalcBiodata onSubmit={handleBiodataSubmit} copy={ef.lock}/>}

                        <div className="calc-result-actions">
                            {unlocked && (
                                <button
                                    type="button"
                                    className="calc-btn"
                                    disabled={pdfBusy}
                                    onClick={downloadPdf}
                                >
                                    {pdfBusy ? t.calc.creatingPdf : t.calc.downloadPdf}
                                </button>
                            )}
                            <button
                                type="button"
                                className="calc-btn-glass"
                                onClick={() => setStepIndex(totalSteps - 1)}
                            >
                                ← {t.calc.backToPrevious}
                            </button>
                            {pdfError && <p className="calc-pdf-error" role="alert">{t.calc.pdfFailed}</p>}
                        </div>

                    </>
                )}
            </main>
        </div>
    );
}

// LanguageProvider comes from src/app/forms/layout.tsx, shared by every calculator.
const EmergencyFundPage = () => <EmergencyFundForm/>;

export default EmergencyFundPage;
