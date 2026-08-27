import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import ProductRail from '../components/ProductRail'
import { useSiteContent } from '../context/SiteContentContext'
import { useProducts } from '../context/ProductContext'
import { supabase } from '../lib/supabase'

const normalizeBanner = (banner, fallbackImage) => ({
  id: banner.id,
  title: banner.title || 'Shop Robbobo',
  subtitle: banner.subtitle || '',
  image: banner.image_url || fallbackImage,
  buttonText: banner.button_text || 'Shop now',
  targetUrl: banner.target_url || '/products',
  sortOrder: Number(banner.sort_order || 0),
})

const normalizeMobileSection = (section) => ({
  title: section?.title || 'Featured collection',
  ctaLabel: section?.ctaLabel || 'See more',
  ctaRoute: section?.ctaRoute || '/products',
  items: Array.isArray(section?.items) ? section.items.slice(0, 4) : [],
})

const Home = () => {
  const navigate = useNavigate()
  const { products } = useProducts()
  const { siteContent } = useSiteContent()
  const categories = siteContent.categories || []
  const homeContent = siteContent.homeContent
  const [activeSlide, setActiveSlide] = useState(0)
  const [heroSlides, setHeroSlides] = useState(homeContent.fallbackSlides)

  useEffect(() => {
    const fetchBanners = async () => {
      const { data, error } = await supabase
        .from('homepage_banners')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })

      if (!error && Array.isArray(data) && data.length) {
        const fallbackImage = homeContent.fallbackSlides[0]?.image || ''
        setHeroSlides(data.map((banner) => normalizeBanner(banner, fallbackImage)))
      } else {
        setHeroSlides(homeContent.fallbackSlides)
      }
    }

    fetchBanners()
  }, [homeContent.fallbackSlides])

  useEffect(() => {
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % heroSlides.length), 5000)
    return () => window.clearInterval(timer)
  }, [heroSlides.length])

  useEffect(() => {
    if (activeSlide >= heroSlides.length) {
      setActiveSlide(0)
    }
  }, [activeSlide, heroSlides.length])

  const active = heroSlides[activeSlide]
  const deals = useMemo(() => products.filter((p) => p.oldPrice).slice(0, 8), [products])
  const topElectronics = useMemo(() => products.filter((p) => p.category === 'Electronics').slice(0, 12), [products])
  const homeFinds = useMemo(() => products.filter((p) => p.category === 'Home & Living').slice(0, 12), [products])
  const fashionFinds = useMemo(() => products.filter((p) => p.category === 'Fashion').slice(0, 12), [products])
  const beautyFinds = useMemo(() => products.filter((p) => p.category === 'Beauty').slice(0, 12), [products])
  const sportsFinds = useMemo(() => products.filter((p) => p.category === 'Sports').slice(0, 12), [products])
  const kidsFinds = useMemo(() => products.filter((p) => p.category === 'Kids & Toys').slice(0, 12), [products])
  const allProducts = useMemo(() => [...products].slice(0, 12), [products])
  const recommended = useMemo(() => [...products].reverse().slice(0, 12), [products])
  const newestProducts = useMemo(() => [...products].reverse().slice(0, 12), [products])
  const mobileCategorySection = useMemo(() => ({
    title: 'Shop top departments',
    ctaLabel: 'See all',
    ctaRoute: '/products',
    items: categories.slice(0, 4).map((category) => ({
      label: category.name,
      image: category.image,
      targetUrl: `/category/${encodeURIComponent(category.name)}`,
    })),
  }), [categories])
  const mobileFeatureSections = useMemo(
    () => [mobileCategorySection, ...(homeContent.mobileFeatureSections || []).map(normalizeMobileSection)].filter((section) => section.items.length),
    [homeContent.mobileFeatureSections, mobileCategorySection]
  )

  const panelSets = (homeContent.panelSets || []).map((panel) => {
    const sourceMap = {
      deals: deals.slice(0, 4),
      Electronics: topElectronics.slice(0, 4),
      'Home & Living': homeFinds.slice(0, 4),
      Fashion: fashionFinds.slice(0, 4),
      Beauty: beautyFinds.slice(0, 4),
      Sports: sportsFinds.slice(0, 4),
      'Kids & Toys': kidsFinds.slice(0, 4),
      recommended: recommended.slice(0, 4),
      newest: newestProducts.slice(0, 4),
    }
    return { ...panel, items: sourceMap[panel.source] || [] }
  }).filter((panel) => panel.items.length)

  const handleHeroAction = () => {
    if (!active?.targetUrl) return
    if (/^https?:\/\//i.test(active.targetUrl)) {
      window.location.href = active.targetUrl
      return
    }
    navigate(active.targetUrl)
  }

  return (
    <div className="amazon-home page-section">
      <section
        className="amazon-home-hero-shell"
        style={{
          backgroundImage: `linear-gradient(90deg, rgba(15,17,17,0.95) 0%, rgba(15,17,17,0.72) 45%, rgba(15,17,17,0.18) 75%, transparent 100%), url(${active?.image || ''})`,
        }}
      >
        <div className="page-shell amazon-home-hero-inner">
          <button type="button" className="amazon-hero-arrow left" onClick={() => setActiveSlide((c) => (c - 1 + heroSlides.length) % heroSlides.length)}>‹</button>
          <div className="amazon-home-hero-copy">
            <h1>{active?.title}</h1>
            <p>{active?.subtitle}</p>
            <button type="button" className="btn-secondary" onClick={handleHeroAction}>{active?.buttonText || 'Shop now'}</button>
          </div>
          <button type="button" className="amazon-hero-arrow right" onClick={() => setActiveSlide((c) => (c + 1) % heroSlides.length)}>›</button>
        </div>
      </section>

      <div className="page-shell amazon-home-shell">
        <section className="amazon-mobile-home mobile-only">
          <div className="amazon-mobile-hero-strip">
            {heroSlides.map((slide, index) => (
              <button
                key={slide.id || `${slide.title}-${index}`}
                type="button"
                className={`amazon-mobile-hero-card ${activeSlide === index ? 'active' : ''}`}
                onClick={() => {
                  setActiveSlide(index)
                  if (slide.targetUrl) {
                    if (/^https?:\/\//i.test(slide.targetUrl)) {
                      window.location.href = slide.targetUrl
                    } else {
                      navigate(slide.targetUrl)
                    }
                  }
                }}
              >
                <img src={slide.image} alt={slide.title} />
                <span>{slide.title}</span>
              </button>
            ))}
          </div>

          {mobileFeatureSections.map((section) => (
            <section key={section.title} className="amazon-mobile-section">
              <h2>{section.title}</h2>
              <div className="amazon-mobile-section-grid">
                {section.items.map((item, itemIndex) => (
                  <button
                    key={`${section.title}-${item.label}-${itemIndex}`}
                    type="button"
                    className="amazon-mobile-section-tile"
                    onClick={() => navigate(item.targetUrl || section.ctaRoute || '/products')}
                  >
                    <div className="amazon-mobile-section-image">
                      <img src={item.image} alt={item.label} />
                    </div>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="amazon-mobile-section-link" onClick={() => navigate(section.ctaRoute || '/products')}>
                {section.ctaLabel}
              </button>
            </section>
          ))}
        </section>

        <section className="amazon-home-panels">
          {panelSets.map((panel) => (
            <div
              key={panel.title}
              className="amazon-home-panel page-card"
              style={{ background: panel.panelBackground || '#fff' }}
            >
              <h2>{panel.title}</h2>
              <div className="amazon-panel-grid">
                {panel.items.map((item) => (
                  <button key={item.id} type="button" className="amazon-panel-tile" onClick={() => navigate(`/product/${item.id}`)}>
                    <div className="amazon-panel-image" style={{ background: panel.tileBackground || '#f7f8f8' }}>
                      <img src={item.image} alt={item.name} />
                    </div>
                    <span>{item.subcategory || item.category}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="amazon-panel-link" onClick={() => navigate(panel.route)}>{homeContent.sections.panelSeeMore}</button>
            </div>
          ))}
        </section>

        <ProductRail title={homeContent.railTitles.electronics} products={topElectronics} seeAllRoute="/category/Electronics" />
        <ProductRail title={homeContent.railTitles.fashion} products={fashionFinds} seeAllRoute="/category/Fashion" />
        <ProductRail title={homeContent.railTitles.home} products={homeFinds} seeAllRoute="/category/Home%20%26%20Living" />
        <ProductRail title={homeContent.railTitles.beauty} products={beautyFinds} seeAllRoute="/category/Beauty" />
        <ProductRail title={homeContent.railTitles.sports} products={sportsFinds} seeAllRoute="/category/Sports" />

        <section className="page-card amazon-strip-card">
          <div className="amazon-section-head">
            <h2>{homeContent.sections.categoriesTitle}</h2>
            <button type="button" className="amazon-panel-link" onClick={() => navigate('/products')}>{homeContent.sections.categoriesCta}</button>
          </div>
          <div className="amazon-cat-row">
            {categories.map((cat) => (
              <button key={cat.name} type="button" className="amazon-cat-chip" onClick={() => navigate(`/category/${encodeURIComponent(cat.name)}`)}>
                <div className="amazon-cat-chip-img">
                  <img src={cat.image} alt={cat.name} />
                </div>
                <span>{cat.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="page-card amazon-strip-card">
          <div className="amazon-section-head">
            <h2>{homeContent.sections.featuredTitle}</h2>
            <button type="button" className="amazon-panel-link" onClick={() => navigate('/products?sort=popular')}>{homeContent.sections.featuredCta}</button>
          </div>
          <div className="products-grid">
            {allProducts.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>

        {topElectronics.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.electronicsTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/category/Electronics')}>{homeContent.sections.electronicsCta}</button>
            </div>
            <div className="products-grid">
              {topElectronics.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        {homeFinds.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.homeTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/category/Home%20%26%20Living')}>{homeContent.sections.homeCta}</button>
            </div>
            <div className="products-grid">
              {homeFinds.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        {fashionFinds.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.fashionTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/category/Fashion')}>{homeContent.sections.fashionCta}</button>
            </div>
            <div className="products-grid">
              {fashionFinds.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        {beautyFinds.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.beautyTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/category/Beauty')}>{homeContent.sections.beautyCta}</button>
            </div>
            <div className="products-grid">
              {beautyFinds.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        {sportsFinds.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.sportsTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/category/Sports')}>{homeContent.sections.sportsCta}</button>
            </div>
            <div className="products-grid">
              {sportsFinds.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        {deals.length > 0 && (
          <section className="page-card amazon-strip-card">
            <div className="amazon-section-head">
              <h2>{homeContent.sections.dealsTitle}</h2>
              <button type="button" className="amazon-panel-link" onClick={() => navigate('/products?deals=true')}>{homeContent.sections.dealsCta}</button>
            </div>
            <div className="products-grid">
              {deals.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </section>
        )}

        <section className="page-card amazon-strip-card">
          <div className="amazon-section-head">
            <h2>{homeContent.sections.recommendedTitle}</h2>
            <button type="button" className="amazon-panel-link" onClick={() => navigate('/products')}>{homeContent.sections.recommendedCta}</button>
          </div>
          <div className="products-grid">
            {recommended.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      </div>
    </div>
  )
}

export default Home
