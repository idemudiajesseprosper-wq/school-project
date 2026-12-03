"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import "./alumni.css";

const STORY_REFRESH_INTERVAL_MS = 15_000;

const INITIAL_FORM = {
  fullName: "",
  email: "",
  graduationYear: "",
  classLevel: "",
  occupation: "",
  rating: "5",
  testimonial: "",
  publicDisplayConsent: false,
  contactConsent: false,
  accuracyConfirmed: false,
  website: "",
};

function scrollPageTo(id) {
  const target = document.getElementById(id);
  if (target)
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
}

function StarRating({ rating }) {
  return (
    <span className="alumni-stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span
          key={star}
          className={star <= rating ? "is-filled" : ""}
          aria-hidden="true"
        >
          &#9733;
        </span>
      ))}
    </span>
  );
}

function TestimonialCard({ story }) {
  const initials = story.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
  return (
    <article className="alumni-story-card">
      <div className="alumni-card-topline">
        <span className="alumni-quote-mark" aria-hidden="true">
          “
        </span>
        <StarRating rating={story.rating} />
      </div>
      <p className="alumni-story-copy">{story.testimonial}</p>
      <div className="alumni-story-person">
        {story.photo ? (
          <img
            className="alumni-avatar"
            src={story.photo}
            alt=""
            loading="lazy"
          />
        ) : (
          <div
            className="alumni-avatar alumni-avatar-fallback"
            aria-hidden="true"
          >
            {initials || "W"}
          </div>
        )}
        <div className="alumni-person-detail">
          <p className="alumni-person-name">{story.name}</p>
          <p className="alumni-person-class">Class of {story.graduationYear}</p>
        </div>
        <time
          className="alumni-published-date"
          dateTime={new Date(story.publishedAt).toISOString()}
        >
          {new Intl.DateTimeFormat("en-NG", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }).format(new Date(story.publishedAt))}
        </time>
      </div>
    </article>
  );
}

export default function AlumniPage() {
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [storiesError, setStoriesError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [photo, setPhoto] = useState(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPublicId, setPhotoPublicId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const submitLock = useRef(false);
  const storyRequestId = useRef(0);

  const refreshStories = useCallback(async ({ showLoading = false } = {}) => {
    const requestId = ++storyRequestId.current;
    if (showLoading) setStoriesLoading(true);

    try {
      const response = await fetch("/api/alumni?page=1", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "Stories are unavailable.");
      if (requestId !== storyRequestId.current) return;

      setStories(data.reviews);
      setHasMore(data.hasMore);
      setPage(1);
      setStoriesError("");
    } catch (error) {
      if (requestId !== storyRequestId.current || !showLoading) return;
      setStoriesError(error.message || "Alumni stories could not be loaded.");
    } finally {
      if (requestId === storyRequestId.current && showLoading)
        setStoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStories({ showLoading: true });
    const intervalId = window.setInterval(() => {
      void refreshStories();
    }, STORY_REFRESH_INTERVAL_MS);
    const refreshOnApproval = (event) => {
      if (event.key === "alumni-stories-updated") void refreshStories();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshStories();
    };

    window.addEventListener("storage", refreshOnApproval);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      ++storyRequestId.current;
      window.clearInterval(intervalId);
      window.removeEventListener("storage", refreshOnApproval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refreshStories]);

  const updateField = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
    setFieldErrors((previous) => ({ ...previous, [name]: "" }));
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    setPhoto(file || null);
    setPhotoUrl("");
    setPhotoPublicId("");
    setFormError("");
    if (!file) return;
    if (
      !new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type) ||
      file.size > 3 * 1024 * 1024
    ) {
      setPhoto(null);
      event.target.value = "";
      setFieldErrors((previous) => ({
        ...previous,
        photoUrl: "Choose a JPG, PNG or WebP image up to 3 MB.",
      }));
      return;
    }
    setUploadingPhoto(true);
    try {
      const uploadData = new FormData();
      uploadData.append("file", file);
      const response = await fetch("/api/alumni/photo", {
        method: "POST",
        body: uploadData,
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.url)
        throw new Error(
          result.message ||
            "Photo upload failed. You can still submit without it.",
        );
      setPhotoUrl(result.url);
      setPhotoPublicId(result.publicId || "");
      setFieldErrors((previous) => ({ ...previous, photoUrl: "" }));
    } catch (error) {
      setFieldErrors((previous) => ({ ...previous, photoUrl: error.message }));
      setPhoto(null);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setStoriesError("");
    try {
      const nextPage = page + 1;
      const response = await fetch(`/api/alumni?page=${nextPage}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.message || "More stories could not be loaded.");
      setStories((previous) => [...previous, ...data.reviews]);
      setPage(nextPage);
      setHasMore(data.hasMore);
    } catch (error) {
      setStoriesError(error.message || "More stories could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  const submitStory = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setFormError("");
    setFieldErrors({});
    try {
      const response = await fetch("/api/alumni", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          graduationYear: Number(form.graduationYear),
          rating: Number(form.rating),
          photo: photoUrl,
          photoPublicId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setFieldErrors(result.errors || {});
        throw new Error(
          result.message ||
            "Your story could not be submitted. Please try again.",
        );
      }
      setSubmitted(true);
      setForm(INITIAL_FORM);
      setPhoto(null);
      setPhotoUrl("");
      setPhotoPublicId("");
    } catch (error) {
      setFormError(
        error.message ||
          "Your story could not be submitted. Your entries are still here so you can try again.",
      );
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="alumni-page">
      <section className="alumni-hero" aria-labelledby="alumni-hero-title">
        <img
          className="alumni-hero-image"
          src="/images/Hero.jpeg"
          alt=""
          fetchPriority="high"
        />
        <div className="alumni-hero-shade" />
        <div className="alumni-hero-inner">
          <p className="alumni-eyebrow">Winners' Foundation School Alumni</p>
          <h1 id="alumni-hero-title">
            Once a Winner,
            <br />
            <em>Always a Winner.</em>
          </h1>
          <p className="alumni-hero-copy">
            Your journey began here. Your story continues everywhere. Share your
            experience and inspire the next generation of Winners.
          </p>
          <div className="alumni-hero-actions">
            <a
              className="alumni-button alumni-button-primary"
              href="#share-story"
              onClick={(event) => {
                event.preventDefault();
                scrollPageTo("share-story");
              }}
            >
              Share Your Story <span aria-hidden="true">&nbsp;&#8599;</span>
            </a>
            <a
              className="alumni-button alumni-button-outline"
              href="#alumni-stories"
              onClick={(event) => {
                event.preventDefault();
                scrollPageTo("alumni-stories");
              }}
            >
              Explore Alumni Stories{" "}
              <span aria-hidden="true">&nbsp;&#8595;</span>
            </a>
          </div>
        </div>
      </section>
      <section className="alumni-intro" aria-labelledby="alumni-pride-title">
        <div className="alumni-intro-inner">
          <p className="alumni-section-kicker">A community for life</p>
          <h2 id="alumni-pride-title">Our Alumni, Our Pride</h2>
          <p className="alumni-intro-copy">
            Every student who passes through Winners' Foundation School becomes
            part of our story. We celebrate the journeys, experiences and
            achievements of our former students and invite them to share how
            their time here helped shape their future.
          </p>
          <div className="alumni-intro-rule" />
        </div>
      </section>
      <section
        id="alumni-stories"
        className="alumni-stories-section"
        aria-labelledby="alumni-stories-title"
      >
        <div className="alumni-section-wrap">
          <div className="alumni-section-heading">
            <div>
              <p className="alumni-section-kicker">The Winner's journey</p>
              <h2 id="alumni-stories-title">Stories From Our Graduates</h2>
            </div>
            <p>
              Hear directly from former students about their experiences at
              Winners' Foundation School.
            </p>
          </div>
          {storiesLoading ? (
            <div className="alumni-loading" role="status">
              <span className="alumni-spinner" /> Loading alumni stories…
            </div>
          ) : storiesError && stories.length === 0 ? (
            <div className="alumni-load-error" role="alert">
              {storiesError}
            </div>
          ) : stories.length === 0 ? (
            <div className="alumni-empty">
              <div className="alumni-empty-icon" aria-hidden="true">
                W
              </div>
              <h3>Be the first to inspire another Winner.</h3>
              <p>
                Your story could be the first to inspire another Winner. Be the
                first to share your experience.
              </p>
              <a
                href="#share-story"
                className="alumni-button alumni-button-primary"
                onClick={(event) => {
                  event.preventDefault();
                  scrollPageTo("share-story");
                }}
              >
                Share your story
              </a>
            </div>
          ) : (
            <>
              <div className="alumni-story-grid">
                {stories.map((story) => (
                  <TestimonialCard key={story.id} story={story} />
                ))}
              </div>
              {storiesError && (
                <p className="alumni-load-error" role="alert">
                  {storiesError}
                </p>
              )}
              {hasMore && (
                <div className="alumni-load-more-wrap">
                  <button
                    className="alumni-button alumni-load-more"
                    type="button"
                    disabled={loadingMore}
                    onClick={loadMore}
                  >
                    {loadingMore && (
                      <span className="alumni-spinner alumni-spinner-dark" />
                    )}
                    {loadingMore ? "Loading stories…" : "Load more stories"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section
        id="share-story"
        className="alumni-story-section"
        aria-labelledby="share-story-title"
      >
        <div className="alumni-form-layout">
          <div className="alumni-form-intro">
            <p className="alumni-section-kicker">Your voice matters</p>
            <h2 id="share-story-title">Share Your Winners' Story</h2>
            <p>
              Your experience matters. Tell us about your journey at Winners'
              Foundation School and how it has influenced the person you are
              today.
            </p>
            <div className="alumni-form-note">
              Every story is reviewed by the school before it is considered for
              publication. Your contact details are kept private.
            </div>
          </div>
          <div className="alumni-form-card">
            {submitted ? (
              <div className="alumni-success" role="status" aria-live="polite">
                <div className="alumni-success-icon" aria-hidden="true">
                  &#10003;
                </div>
                <h3>Thank you for sharing your story!</h3>
                <p>
                  Your testimonial has been submitted successfully. Our school
                  administration will review your submission before it appears
                  on the website.
                </p>
                <Link className="alumni-button alumni-home-button" href="/">
                  Return to homepage
                </Link>
              </div>
            ) : (
              <>
                <h3>Your alumni story</h3>
                <form onSubmit={submitStory}>
                  <div className="alumni-honeypot" aria-hidden="true">
                    <label htmlFor="alumni-website">
                      Leave this field empty
                    </label>
                    <input
                      id="alumni-website"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={form.website}
                      onChange={updateField}
                    />
                  </div>
                  <div className="alumni-form-grid">
                    <div className="alumni-field">
                      <label htmlFor="alumni-full-name">
                        Full name <span className="alumni-required">*</span>
                      </label>
                      <input
                        id="alumni-full-name"
                        name="fullName"
                        autoComplete="name"
                        required
                        minLength={2}
                        maxLength={120}
                        value={form.fullName}
                        onChange={updateField}
                        placeholder="Your full name"
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        aria-describedby={
                          fieldErrors.fullName
                            ? "alumni-full-name-error"
                            : undefined
                        }
                      />
                      {fieldErrors.fullName && (
                        <p
                          id="alumni-full-name-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.fullName}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field">
                      <label htmlFor="alumni-email">
                        Email address <span className="alumni-required">*</span>
                      </label>
                      <input
                        id="alumni-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        maxLength={254}
                        value={form.email}
                        onChange={updateField}
                        placeholder="you@example.com"
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={
                          fieldErrors.email ? "alumni-email-error" : undefined
                        }
                      />
                      {fieldErrors.email && (
                        <p
                          id="alumni-email-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field">
                      <label htmlFor="alumni-year">
                        Graduation year{" "}
                        <span className="alumni-required">*</span>
                      </label>
                      <input
                        id="alumni-year"
                        name="graduationYear"
                        type="number"
                        required
                        min="1950"
                        max={new Date().getFullYear()}
                        value={form.graduationYear}
                        onChange={updateField}
                        placeholder="e.g. 2018"
                        aria-invalid={Boolean(fieldErrors.graduationYear)}
                        aria-describedby={
                          fieldErrors.graduationYear
                            ? "alumni-year-error"
                            : undefined
                        }
                      />
                      {fieldErrors.graduationYear && (
                        <p
                          id="alumni-year-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.graduationYear}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field">
                      <label htmlFor="alumni-rating">
                        Your rating <span className="alumni-required">*</span>
                      </label>
                      <select
                        id="alumni-rating"
                        name="rating"
                        required
                        value={form.rating}
                        onChange={updateField}
                        aria-invalid={Boolean(fieldErrors.rating)}
                        aria-describedby={
                          fieldErrors.rating ? "alumni-rating-error" : undefined
                        }
                      >
                        <option value="5">
                          &#9733;&#9733;&#9733;&#9733;&#9733; &#8212; Excellent
                        </option>
                        <option value="4">
                          &#9733;&#9733;&#9733;&#9733;&#9734; &#8212; Very good
                        </option>
                        <option value="3">
                          &#9733;&#9733;&#9733;&#9734;&#9734; &#8212; Good
                        </option>
                        <option value="2">
                          &#9733;&#9733;&#9734;&#9734;&#9734; &#8212; Fair
                        </option>
                        <option value="1">
                          &#9733;&#9734;&#9734;&#9734;&#9734; &#8212; Needs
                          improvement
                        </option>
                      </select>
                      {fieldErrors.rating && (
                        <p
                          id="alumni-rating-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.rating}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field">
                      <label htmlFor="alumni-class-level">
                        Class attended{" "}
                        <span className="alumni-optional">(Optional)</span>
                      </label>
                      <input
                        id="alumni-class-level"
                        name="classLevel"
                        maxLength={100}
                        value={form.classLevel}
                        onChange={updateField}
                        placeholder="e.g. Primary 6 or SS3"
                        aria-invalid={Boolean(fieldErrors.classLevel)}
                        aria-describedby={
                          fieldErrors.classLevel
                            ? "alumni-class-level-error"
                            : undefined
                        }
                      />
                      {fieldErrors.classLevel && (
                        <p
                          id="alumni-class-level-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.classLevel}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field">
                      <label htmlFor="alumni-occupation">
                        Occupation{" "}
                        <span className="alumni-optional">(Optional)</span>
                      </label>
                      <input
                        id="alumni-occupation"
                        name="occupation"
                        maxLength={160}
                        value={form.occupation}
                        onChange={updateField}
                        placeholder="e.g. Teacher, designer or entrepreneur"
                        aria-invalid={Boolean(fieldErrors.occupation)}
                        aria-describedby={
                          fieldErrors.occupation
                            ? "alumni-occupation-error"
                            : undefined
                        }
                      />
                      {fieldErrors.occupation && (
                        <p
                          id="alumni-occupation-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.occupation}
                        </p>
                      )}
                    </div>
                    <div className="alumni-field alumni-field-full">
                      <label htmlFor="alumni-testimonial">
                        Your story <span className="alumni-required">*</span>
                      </label>
                      <textarea
                        id="alumni-testimonial"
                        name="testimonial"
                        required
                        minLength={20}
                        maxLength={2000}
                        value={form.testimonial}
                        onChange={updateField}
                        placeholder="Share a memory, a lesson, or a way your time at Winners' helped shape your journey…"
                        aria-invalid={Boolean(fieldErrors.testimonial)}
                        aria-describedby={
                          fieldErrors.testimonial
                            ? "alumni-story-error"
                            : "alumni-story-help"
                        }
                      />
                      {fieldErrors.testimonial ? (
                        <p
                          id="alumni-story-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.testimonial}
                        </p>
                      ) : (
                        <p id="alumni-story-help" className="alumni-help">
                          Please write between 20 and 2,000 characters.
                        </p>
                      )}
                    </div>
                    <div className="alumni-field alumni-field-full">
                      <label htmlFor="alumni-photo">
                        Alumni photograph{" "}
                        <span className="alumni-optional">(optional)</span>
                      </label>
                      <input
                        className="alumni-file-input"
                        id="alumni-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoChange}
                        aria-invalid={Boolean(fieldErrors.photoUrl)}
                        aria-describedby={
                          fieldErrors.photoUrl
                            ? "alumni-photo-error"
                            : "alumni-photo-help"
                        }
                      />
                      {fieldErrors.photoUrl ? (
                        <p
                          id="alumni-photo-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.photoUrl}
                        </p>
                      ) : (
                        <p id="alumni-photo-help" className="alumni-help">
                          JPG, PNG or WebP, up to 3 MB. A photo is optional.
                        </p>
                      )}
                      {photo && photoUrl && (
                        <div className="alumni-photo-preview">
                          <img
                            src={photoUrl}
                            alt="Preview of the selected alumni photograph"
                          />
                          Photo ready to include
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="alumni-consents">
                    <label className="alumni-checkbox-row">
                      <input
                        type="checkbox"
                        name="publicDisplayConsent"
                        checked={form.publicDisplayConsent}
                        onChange={updateField}
                      />
                      <span>
                        I give permission for the school to display my full name
                        with my published story. If unchecked, my name will not
                        be shown.
                      </span>
                    </label>
                    <label className="alumni-checkbox-row">
                      <input
                        type="checkbox"
                        name="contactConsent"
                        checked={form.contactConsent}
                        onChange={updateField}
                      />
                      <span>
                        I agree that the school may contact me regarding alumni
                        activities and updates. (Optional)
                      </span>
                    </label>
                    <div>
                      <label className="alumni-checkbox-row">
                        <input
                          type="checkbox"
                          name="accuracyConfirmed"
                          required
                          checked={form.accuracyConfirmed}
                          onChange={updateField}
                          aria-invalid={Boolean(fieldErrors.accuracyConfirmed)}
                          aria-describedby={
                            fieldErrors.accuracyConfirmed
                              ? "alumni-accuracy-error"
                              : undefined
                          }
                        />
                        <span>
                          I confirm that the information and experiences shared
                          in this submission are genuine and accurate to the
                          best of my knowledge.{" "}
                          <span className="alumni-required">*</span>
                        </span>
                      </label>
                      {fieldErrors.accuracyConfirmed && (
                        <p
                          id="alumni-accuracy-error"
                          className="alumni-field-error"
                        >
                          {fieldErrors.accuracyConfirmed}
                        </p>
                      )}
                    </div>
                  </div>
                  {formError && (
                    <div className="alumni-form-error" role="alert">
                      {formError}
                    </div>
                  )}
                  <button
                    className="alumni-button alumni-submit"
                    type="submit"
                    disabled={submitting || uploadingPhoto}
                  >
                    {(submitting || uploadingPhoto) && (
                      <span className="alumni-spinner" aria-hidden="true" />
                    )}
                    {uploadingPhoto
                      ? "Uploading photo…"
                      : submitting
                        ? "Submitting your story…"
                        : "Submit Your Story"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
