import {useEffect, useState, type FormEvent} from 'react';
import {ArrowLeft, ArrowRight, UserCheck} from 'lucide-react';
import {DEPARTMENTS, type DepartmentName} from '../types/gallery';
import {
  loadUploaderFromStorage,
  saveUploaderToStorage,
} from '../utils/imageUtils';

interface UploaderDetailsPageProps {
  initialName?: string;
  initialDepartment?: DepartmentName | '';
  onBack: () => void;
  onConfirm: (name: string, department: DepartmentName) => void;
}

export function UploaderDetailsPage({
  initialName,
  initialDepartment,
  onBack,
  onConfirm,
}: UploaderDetailsPageProps) {
  const [name, setName] = useState(initialName || '');
  const [department, setDepartment] = useState<DepartmentName | ''>(
    initialDepartment || '',
  );
  const [rememberedLoaded, setRememberedLoaded] = useState(false);
  const [errors, setErrors] = useState<{name?: string; department?: string}>({});

  useEffect(() => {
    const stored = loadUploaderFromStorage();
    if (!initialName && stored.name) {
      setName(stored.name);
      setRememberedLoaded(true);
    }
    if (!initialDepartment && stored.department) {
      setDepartment(stored.department);
      setRememberedLoaded(true);
    }
  }, [initialName, initialDepartment]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const nextErrors: {name?: string; department?: string} = {};

    if (!trimmedName) {
      nextErrors.name = 'Please enter your Student or Staff name.';
    } else if (trimmedName.length < 2) {
      nextErrors.name = 'Name must be at least 2 characters.';
    }

    if (!department || !(DEPARTMENTS as readonly string[]).includes(department)) {
      nextErrors.department = 'Please select your department.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const validDept = department as DepartmentName;
    saveUploaderToStorage(trimmedName, validDept);
    onConfirm(trimmedName, validDept);
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-emerald-700/30 hover:bg-emerald-50/50 hover:text-emerald-800 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
      </div>

      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-10">
        <div className="space-y-2 border-b border-slate-100 pb-6">
          <p className="text-xs font-semibold tracking-wide text-emerald-800">
            Step 1 of 2 · Uploader Details
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Who is uploading?
          </h1>
          <p className="text-sm text-slate-600">
            Enter your name and select the department where these photos belong. Your
            details will be remembered on this device for future uploads.
          </p>
        </div>

        {rememberedLoaded && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-900">
            <UserCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              Loaded your previously saved details. You can edit them below if needed.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          <div>
            <label
              htmlFor="uploader-name"
              className="block text-sm font-semibold text-slate-800"
            >
              Student / Staff Name <span className="text-red-600">*</span>
            </label>
            <input
              id="uploader-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({...prev, name: undefined}));
              }}
              placeholder="e.g., Rohith Kumar or Dr. Meena"
              className={`mt-2 block h-12 w-full rounded-xl border bg-white px-4 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none ${
                errors.name
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                  : 'border-slate-300 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200'
              }`}
            />
            {errors.name && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{errors.name}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="uploader-department"
              className="block text-sm font-semibold text-slate-800"
            >
              Department Name <span className="text-red-600">*</span>
            </label>
            <select
              id="uploader-department"
              required
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value as DepartmentName | '');
                if (errors.department) {
                  setErrors((prev) => ({...prev, department: undefined}));
                }
              }}
              className={`mt-2 block h-12 w-full rounded-xl border bg-white px-4 text-base text-slate-900 transition-colors focus:outline-none ${
                errors.department
                  ? 'border-red-400 focus:border-red-600 focus:ring-2 focus:ring-red-200'
                  : 'border-slate-300 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200'
              }`}
            >
              <option value="">Select department…</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            {errors.department && (
              <p className="mt-1.5 text-xs font-medium text-red-700">
                {errors.department}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Back
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-8 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 active:scale-[0.99]"
            >
              <span>OK</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
